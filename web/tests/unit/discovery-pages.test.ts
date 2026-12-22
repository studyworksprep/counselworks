import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discoverPages, fetchPage, publicUrl } from "@/lib/colleges/discovery/pages";

const campus = { unitId: 1, name: "Example College", url: "https://www.example.edu/", domain: "example.edu" };
const home = campus.url;
const catalog = "https://catalog.example.edu/";
const html = (content: string, headers = {}) => new Response(content, { headers: { "Content-Type": "text/html", ...headers } });
const missing = () => new Response(null, { status: 404 });
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });
const article = (topic: string) => "<title>" + topic + "</title><main>" + (topic + " details. ").repeat(30) + "</main>";

// Advance only the crawler's clock, leaving fetch/streams and abort signals native.
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date", "setTimeout"] }); });
afterEach(() => { vi.useRealTimers(); });

async function finish<T>(work: Promise<T>) {
  await vi.runAllTimersAsync();
  return work;
}

describe("public college page discovery", () => {
  it("only resolves relative links in a page context, never in saved source URLs", () => {
    expect(publicUrl(campus, "/majors")).toBeNull();
    expect(publicUrl(campus, "/majors#table", home)?.href).toBe(home + "majors");
    expect(publicUrl(campus, catalog + "majors")?.href).toBe(catalog + "majors");
  });

  it("limits traversal to two hops, skips duplicates and ignores thin pages", async () => {
    const urls: string[] = [];
    const request: typeof fetch = async (url) => {
      urls.push(String(url));
      if (url === home + "robots.txt") return missing();
      if (url === home) return html('<a href="/majors">Majors</a><a href="/clubs">Clubs</a>');
      if (url === home + "majors") return html('<a href="/majors/next">Majors</a>');
      if (url === home + "clubs") return html(article("A repeated page") + "<span>Majors</span>");
      return html(article("A repeated page") + '<a href="/majors/third">Majors</a>');
    };
    const pages = await finish(discoverPages(campus, request));
    expect(pages).toHaveLength(1);
    expect(urls).toContain(home + "majors/next");
    expect(urls).not.toContain(home + "majors/third");
  });

  it("follows two hops, diversifies topics and returns the same visible text used for source checks", async () => {
    const urls: string[] = [];
    const request: typeof fetch = async (url, init) => {
      urls.push(String(url));
      expect(init).toMatchObject({ cache: "no-store", credentials: "omit", redirect: "manual" });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      expect(init?.headers).toMatchObject({ "User-Agent": expect.stringContaining("CounselworksCollegeResearch") });
      switch (String(url)) {
        case home: return html('<a href="/academics">Academics</a><a href="/aid">Scholarships</a>' +
          '<a href="/requirements">First-year admissions</a><a href="/clubs">Student organizations</a>' +
          '<a href="/merit">Merit Scholarships</a>');
        case home + "academics": return html('<nav><a href="' + catalog + 'majors#programs">Majors and minors</a></nav>');
        case catalog + "majors": return html('<title>Our &amp; your   majors</title><header>Menu</header><script>Ignore</script>' +
          '<main>  Bachelor’s  \n degrees ' + "include science. ".repeat(20) + "</main><footer>Contact</footer>");
        default: return String(url).endsWith("robots.txt") ? missing() : html(article(String(url)));
      }
    };
    const pages = await finish(discoverPages(campus, request));
    expect(pages).toHaveLength(4);
    expect(pages.map((p) => p.url)).toEqual(expect.arrayContaining([catalog + "majors", home + "aid", home + "requirements", home + "clubs"]));
    expect(pages.find((p) => p.url === catalog + "majors")).toMatchObject({
      title: "Our & your majors",
      text: "Our & your majors Bachelor’s degrees " + "include science. ".repeat(20).trim(),
    });
    expect(urls.filter((url) => url.endsWith("robots.txt"))).toEqual([home + "robots.txt", catalog + "robots.txt"]);
    expect(urls).not.toContain(home + "merit");
  });

  it("rejects off-campus, user-hosted, insecure, action, query, download and nofollow links before requesting them", async () => {
    const unsafe = [
      "http://example.edu/", "https://outside.edu/", "https://example.edu.invalid/",
      "https://badexample.edu/", "https://www.example.edu@evil.edu/", "https://user@example.edu/",
      "https://www.example.edu:8443/", "https://private.example.edu/", "https://127.0.0.1/",
      "mailto:help@example.edu", "/search", "/%6cogin", "/login/sso", "/download/major",
      "/majors.pdf", "/majors?area=cs", "#majors", "/majors%2Fprivate",
    ];
    const links = unsafe.map((url) => '<a href="' + url + '">Majors</a>').join("") +
      '<a href="/x" download>Majors</a><a href="/y" rel="external NoFollow">Majors</a>';
    const urls: string[] = [];
    const request: typeof fetch = async (url) => {
      urls.push(String(url));
      return url === home ? html(links) : missing();
    };
    expect(await finish(discoverPages(campus, request))).toEqual([]);
    expect(await finish(fetchPage(campus, "https://elsewhere.edu/", request))).toBeNull();
    expect(urls).toEqual([home + "robots.txt", home]);
  });

  it("checks the destination's robots policy before following campus redirects and never follows an external redirect", async () => {
    const urls: string[] = [];
    const request: typeof fetch = async (url) => {
      urls.push(String(url));
      if (url === home + "robots.txt") return missing();
      if (url === catalog + "robots.txt") return new Response("User-agent: *\nDisallow: /*");
      return redirect(url === home ? catalog + "majors" : "https://external.edu/");
    };
    expect(await finish(fetchPage(campus, home, request))).toBeNull();
    expect(await finish(fetchPage(campus, home + "out", request))).toBeNull();
    expect(urls).toEqual([home + "robots.txt", home, catalog + "robots.txt", home + "robots.txt", home + "out"]);
  });

  it("uses specific agent rules, longest match and crawl delay for every request", async () => {
    const urls: string[] = [], times: number[] = [];
    const request: typeof fetch = async (url) => {
      urls.push(String(url));
      times.push(Date.now());
      if (url === home + "robots.txt") return new Response(
        "User-agent: *\nDisallow: /\nUser-agent: CounselworksCollegeResearch\n" +
        "Disallow: /majors/*\nAllow: /majors/open$ # exception\nCrawl-delay: 1.5");
      if (url === home) return html('<a href="/majors/private">Majors</a><a href="/majors/open">Majors</a><a href="/majors/open/sub">Majors</a>');
      return html(article("Undergraduate majors"));
    };
    expect(await finish(discoverPages(campus, request))).toHaveLength(1);
    expect(urls).toEqual([home + "robots.txt", home, home + "majors/open"]);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(1500);
    expect(times[2] - times[1]).toBeGreaterThanOrEqual(1500);
  });

  it.each([401, 403, 429, 500, 503])("fails closed on robots status %s and never fetches content", async (status) => {
    const request = vi.fn(async () => new Response(null, { status }));
    expect(await finish(discoverPages(campus, request))).toEqual([]);
    expect(request).toHaveBeenCalledOnce();
  });

  it("does not retrieve further links when a host rate-limits the crawler", async () => {
    const urls: string[] = [];
    const request: typeof fetch = async (url) => {
      urls.push(String(url));
      if (url === home + "robots.txt") return missing();
      if (url === home) return html('<a href="/majors">Majors</a><a href="/clubs">Clubs</a>');
      return new Response(null, { status: 429 });
    };
    expect(await finish(discoverPages(campus, request))).toEqual([]);
    expect(urls).toEqual([home + "robots.txt", home, home + "majors"]);
  });

  it("skips restricted, non-HTML and oversized responses including those without Content-Length", async () => {
    for (const response of [
      html('<meta name="robots" content="index, nofollow">' + article("Page")),
      html(article("Page"), { "X-Robots-Tag": "noindex" }),
      html(article("Page"), { "Content-Length": "3000000" }),
      html("x".repeat(2 * 1024 * 1024 + 1)),
      new Response(article("Page")),
      redirect(home),
    ]) {
      expect(await finish(fetchPage(campus, home, async (url) => url === home ? response : missing()))).toBeNull();
    }
  });

  it("caps total requests including robots and stops before waiting past the deadline", async () => {
    const links = Array.from({ length: 100 }, (_, i) => '<a href="/majors/' + i + '">Majors</a>').join("");
    const request = vi.fn(async (url: RequestInfo | URL) => url === home ? html(links) : missing());
    expect(await finish(discoverPages(campus, request))).toEqual([]);
    expect(request).toHaveBeenCalledTimes(14);
    const slow = vi.fn(async () => new Response("User-agent: *\nCrawl-delay: 60"));
    expect(await finish(discoverPages(campus, slow))).toEqual([]);
    expect(slow).toHaveBeenCalledOnce();
  });
});
