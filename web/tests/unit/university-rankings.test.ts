import { parse } from "next/dist/compiled/node-html-parser";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UniversityRankings } from "@/components/colleges/university-rankings";
import { rankingProviders, type RankingProvider, type UniversityRankingLink } from "@/lib/colleges/rankings/publishers";

const announcement: UniversityRankingLink = {
  unitId: 139658,
  provider: "usnews",
  edition: 2027,
  url: "https://news.emory.edu/stories/2026/09/us-news-emory-undergraduate-rankings",
  checkedAt: "2026-12-22T16:00:00Z",
};
const render = (links: readonly UniversityRankingLink[], compact = false) =>
  parse(renderToStaticMarkup(createElement(UniversityRankings, { links, compact })));

describe("university ranking announcements", () => {
  it("omits empty sections in both full and compact panels", () => {
    expect(render([]).text).toBe("");
    expect(render([], true).text).toBe("");
  });

  it.each([false, true])("keeps approved topics visible without exposing the underlying claim (compact=%s)", (compact) => {
    const claim = {
      ...announcement, topics: ["National Universities", "Best Value", "Undergraduate Business"],
      title: "Confidential review", value: "#17", evidence: "Private quotation", reviewer: "Staff member",
    };
    const panel = render([claim], compact);
    expect(panel.toString()).not.toMatch(/Confidential review|#17|Private quotation|Staff member/);
    expect(panel.text).toContain("Colleges choose which results to share");
    expect(panel.text).toContain("don’t affect your match");
    const details = panel.querySelectorAll("details");
    expect(details).toHaveLength(1);
    expect(details[0].querySelectorAll("summary")[0].text).toBe("How U.S. News evaluates colleges");
    details[0].remove();
    expect(panel.text).toContain("U.S. News · 2027");
    expect(panel.text).toContain("Checked Dec 22, 2026");
    expect(panel.text).toContain("National Universities · Best Value · Undergraduate Business");
    expect(panel.querySelectorAll("a").map((a) => a.getAttribute("href"))).toEqual([announcement.url]);
  });

  it("offers the six publisher guides next to the university links with accessible, closed disclosures", () => {
    const providers: RankingProvider[] = ["usnews", "niche", "forbes", "princeton", "money", "time"];
    const panel = render(providers.map((provider) => ({ ...announcement, provider })));
    const items = panel.querySelectorAll('ul[aria-label="University ranking announcements"] li');
    expect(items).toHaveLength(6);
    for (const [i, item] of items.entries()) {
      const guide = rankingProviders[providers[i]];
      expect(item.text).toContain(guide.name);
      expect(item.text).toContain(guide.method);
      expect(item.querySelectorAll("details[open]")).toHaveLength(0);
      expect(item.querySelectorAll("details a")[0].getAttribute("href")).toBe(guide.methodology);
      const anchors = item.querySelectorAll("a");
      expect(anchors).toHaveLength(2);
      for (const link of anchors) {
        expect(link.getAttribute("href")).toMatch(/^https:\/\//);
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.getAttribute("rel")).toBe("noopener noreferrer");
        expect(link.text).toContain("opens in a new tab");
      }
    }
  });

  it("keeps distinct articles together by edition and separates earlier announcements per publisher", () => {
    const earlier = { ...announcement, edition: 2026, url: "https://news.emory.edu/earlier" };
    const second = { ...announcement, url: "https://news.emory.edu/undergraduate" };
    const niche = { ...earlier, provider: "niche" as const, url: "https://news.emory.edu/niche" };
    const panel = render([earlier, second, niche, announcement]);
    const disclosures = panel.querySelectorAll("details");
    expect(disclosures).toHaveLength(3);
    const history = disclosures.find((node) => node.text.includes("Earlier U.S. News announcements"))!;
    expect(history.querySelectorAll("a").map((a) => a.getAttribute("href"))).toEqual([earlier.url]);
    for (const section of disclosures) section.remove();
    expect(panel.text).not.toContain("U.S. News · 2026");
    expect(panel.text).toContain("Niche · 2026");
    expect(panel.text).toContain("U.S. News · 2027 · Article 1");
    expect(panel.text).toContain("U.S. News · 2027 · Article 2");
    expect(panel.querySelectorAll("a").map((a) => a.getAttribute("href"))).toEqual([announcement.url, second.url, niche.url]);
  });
});
