import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publicUrl } from "@/lib/colleges/discovery/pages";
import { discoverRankingPages, fetchRankingPage, rankingSeeds, rankingUrl } from "@/lib/colleges/discovery/ranking-pages";
import { discoveryCampuses } from "@/lib/colleges/discovery/targets";

const home = "https://www.example.edu/";
const news = "https://news.example.edu/";
const campus = { unitId: 1, domain: "example.edu", name: "Example University", url: home };
const html = (text: string) => new Response(text, { headers: { "Content-Type": "text/html" } });
const missing = () => new Response(null, { status: 404 });
const redirect = (target: string) => new Response(null, { status: 302, headers: { location: target } });
const link = (url: string, title: string) => '<a href="' + url + '">' + title + '</a>';
const story = (name: string) => "<title>" + name + "</title><p>Example University ranked among the best colleges in " + name + " for 2027.</p>";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout"] });
  vi.setSystemTime(new Date("2026-12-23T14:00:00Z"));
});
afterEach(() => { vi.useRealTimers(); });
async function finish<T>(work: Promise<T>) {
  await vi.runAllTimersAsync();
  return work;
}

describe("university ranking reports", () => {
  it("checks every seed against the exact catalog campus, including both schools on the shared site", () => {
    for (const [unitId, urls] of rankingSeeds) {
      const target = discoveryCampuses.get(unitId)!;
      for (const url of urls) expect(rankingUrl(target, url)?.href).toBe(url);
    }
    for (const unitId of [139658, 134130, 134097, 135726, 174747, 174792]) expect(rankingSeeds.has(unitId)).toBe(true);
    expect(rankingUrl(discoveryCampuses.get(134130)!, rankingSeeds.get(139658)![0])).toBeNull();
  });

  it("keeps official news, department and IR hosts separate from existing program searches", () => {
    for (const host of ["news", "ir", "business", "engineering", "news.engineering"]) {
      const url = "https://" + host + ".example.edu/rankings";
      expect(publicUrl(campus, url)).toBeNull();
      expect(rankingUrl(campus, url)?.href).toBe(url);
    }
    for (const bad of [
      "http://news.example.edu/", "https://news.example.edu.other.edu/", "https://private.example.edu/",
      "https://user.news.example.edu/", "https://www.usnews.com/", "https://time.com/", "https://www.niche.com/",
      "/rankings", news + "admin", news + "api/rankings", news + "download.pdf", news + "?rank=2027",
    ]) expect(rankingUrl(campus, bad)).toBeNull();
  });

  it.each([
    ["U.S. News", "us-news"], ["Niche", "niche"], ["Forbes", "forbes"],
    ["The Princeton Review", "princeton-review"], ["Money", "money"], ["TIME", "time"],
  ])("finds %s announcements through a newsroom and returns the exact page used for later checks", async (name, slug) => {
    const url = news + "2026/" + slug + "-rankings";
    const visited: string[] = [];
    const request: typeof fetch = async (href, options) => {
      visited.push(String(href));
      expect(options).toMatchObject({ credentials: "omit", cache: "no-store", redirect: "manual" });
      if (href === home) return html(link(news, "University news"));
      if (href === news) return html(link(url, "Our ranking") + link("/2026/grad", name + " graduate rankings"));
      if (href === url) return html(story(name) + link("/third", "Other rankings"));
      return missing();
    };
    const results = await finish(discoverRankingPages(campus, request));
    expect(visited).toEqual([home + "robots.txt", home, news + "robots.txt", news, url]);
    expect(results).toHaveLength(1);
    expect(results[0]).toEqual(await finish(fetchRankingPage(campus, url, request)));
    expect(results[0].text).toContain(name);
  });

  it("discovers department and institutional reports, ignores navigation-only and duplicate results", async () => {
    const ir = "https://ir.example.edu/";
    const business = "https://business.example.edu/";
    const request: typeof fetch = async (href) => {
      if (href === home) return html(link(ir, "Institutional Research") + link(business, "Business") + link("/facts", "Facts and figures"));
      if (href === ir) return html(link("/report", "Rankings") + link("/duplicate", "Rankings"));
      if (href === business) return html(link("/awards", "Forbes rankings"));
      if (href === business + "awards") return html(story("Forbes"));
      if (href === home + "facts") return html("<p>Some facts about our campus.</p><footer>TIME college rankings</footer>");
      if (href === ir + "report" || href === ir + "duplicate") return html(story("U.S. News"));
      return missing();
    };
    const results = await finish(discoverRankingPages(campus, request));
    expect(results.map((p) => p.url).sort()).toEqual([business + "awards", ir + "report"]);
  });

  it("replaces dated seeds with new stories each season, keeping the first search independent of stale links", async () => {
    const emory = discoveryCampuses.get(139658)!;
    const seed = rankingSeeds.get(139658)![0];
    const newer = "https://news.emory.edu/stories/2027/09/latest-rankings";
    const requests: string[] = [];
    const request: typeof fetch = async (href) => {
      requests.push(String(href));
      if (href === "https://www.emory.edu/") return html(link("https://news.emory.edu/", "Newsroom"));
      if (href === "https://news.emory.edu/") return html(link(newer, "New 2028 U.S. News rankings") + link(seed, "Our previous rankings"));
      if (href === seed || href === newer) return html(story("U.S. News"));
      return missing();
    };
    vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    expect((await finish(discoverRankingPages(emory, request)))[0].url).toBe(seed);
    requests.length = 0;
    vi.setSystemTime(new Date("2027-09-23T00:00:00Z"));
    expect((await finish(discoverRankingPages(emory, request)))[0].url).toBe(newer);
    expect(requests).not.toContain(seed);
  });

  it("obeys nofollow, robots on redirects and restricted pages even on rechecks", async () => {
    const visited: string[] = [];
    const request: typeof fetch = async (href) => {
      visited.push(String(href));
      if (href === home) return html('<a rel="nofollow" href="/rankings">Rankings</a>' + link(news + "rankings", "Rankings"));
      if (href === news + "robots.txt") return new Response("User-agent: *\nDisallow: /rankings");
      if (href === home + "restricted") return html('<meta name="robots" content="noindex">' + story("TIME"));
      if (href === home + "redirect") return redirect(news + "rankings");
      if (href === home + "outside") return redirect("https://www.forbes.com/");
      return missing();
    };
    expect(await finish(discoverRankingPages(campus, request))).toEqual([]);
    expect(visited).toEqual([home + "robots.txt", home, news + "robots.txt"]);
    for (const path of ["restricted", "redirect", "outside"]) {
      expect(await finish(fetchRankingPage(campus, home + path, request))).toBeNull();
    }
    expect(visited).not.toContain(news + "rankings");
    expect(visited.join(" ")).not.toContain("forbes.com");
  });

  it("uses one bounded request budget and prefers diverse publishers within four pages", async () => {
    const links = Array.from({ length: 40 }, (_, i) => link("/forbes/" + i, "Forbes ranking")).join("") +
      link("/niche", "Niche rankings") + link("/time", "TIME rankings") + link("/us", "U.S. News rankings");
    const failing = vi.fn(async (href: RequestInfo | URL) => href === home ? html(links) : missing());
    expect(await finish(discoverRankingPages(campus, failing))).toEqual([]);
    expect(failing).toHaveBeenCalledTimes(14);
    const request: typeof fetch = async (href) => {
      if (href === home) return html(links);
      if (href === home + "robots.txt") return missing();
      if (href === home + "us") return html(story("U.S. News"));
      return html(story(String(href).slice(home.length)));
    };
    const pages = await finish(discoverRankingPages(campus, request));
    expect(pages.map((p) => p.url)).toEqual(["forbes/0", "niche", "time", "us"].map((path) => home + path));
  });
});
