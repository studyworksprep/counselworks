import { parse } from "next/dist/compiled/node-html-parser";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CollegeRankings, RankingDetails } from "@/components/colleges/college-rankings";
import { rankingsFor } from "@/lib/colleges/rankings";
import { buildCatalog, position } from "@/lib/colleges/rankings/catalog";
import editions from "@/lib/colleges/rankings/editions.json";
import fy25 from "@/lib/colleges/rankings/herd-2025.json";
import fy24 from "@/lib/colleges/rankings/herd-2024.json";

vi.mock("server-only", () => ({}));

const today = "2026-12-20";
const campuses = { 100001: ["110701"], 100002: ["260101"] };
const entry = { unitId: 100001, rank: 4, tied: false };
const data = { rights: "public", permission: "https://example.org/reuse", attribution: "Sample", fieldSize: 10, entries: [entry] };
const testEdition = { ...editions[0], data, provider: "Example", title: "Sample", series: "sample" };

describe("published rankings", () => {
  it("uses one exact UNITID, the publisher’s original denominator and each edition’s own methodology", () => {
    expect(fy25).toHaveLength(777);
    expect(fy24).toHaveLength(648);
    const { rankings, guides } = rankingsFor(139658, today);
    expect(rankings).toHaveLength(1);
    const { current, history } = rankings[0];
    expect(position(current)).toBe("#30 of 934");
    expect(current.result.value).toBe(1283202000);
    expect(position(history[0])).toBe("#29 of 925");
    expect(history[0].method.source).toContain("nsf26304");
    expect(guides.find((g) => g.program === "110701")?.weights?.["Overall college grade"]).toBe(36.8);
    expect(guides).toHaveLength(5);
    expect(guides.some((g) => "data" in g)).toBe(false);
    expect(rankingsFor(999999, today)).toEqual({ rankings: [], guides: [] });
    expect(rankingsFor(null, today).rankings).toEqual([]);
    expect(rankingsFor(139658, "2026-12-19").rankings).toEqual([]);
  });

  it("renders disclosure controls, dates, dollar units, links, ties and imputation", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(today));
    try {
      const render = (unitId: number, compact = false) => renderToStaticMarkup(createElement(CollegeRankings, { unitId, compact }));
      const html = render(139658);
      expect(html).toContain("<summary");
      expect(html).toContain("Earlier editions");
      expect(html).toContain("Dec 20, 2026");
      expect(html).toContain("$1,283,202,000");
      expect(html).toContain("noopener noreferrer");
      expect(html).toContain("Washington Monthly");
      expect(html).not.toContain("estimated by NCSES");
      const compact = render(165820, true);
      expect(compact).toContain("#928 (tie) of 934");
      expect(compact).toContain("estimated by NCSES");
      expect(render(999999)).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows eligible publisher lists before opening the methods and distinguishes research spending from teaching", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(today));
    try {
      const render = (unitId: number, compact = false) => parse(renderToStaticMarkup(createElement(CollegeRankings, { unitId, compact })));
      const emory = render(139658);
      const { rankings, guides } = rankingsFor(139658, today);
      const links = emory.querySelectorAll('ul[aria-label="Publisher ranking lists"] a');
      expect(links.map((a) => a.getAttribute("href"))).toEqual(guides.map((g) => g.source));
      for (const [index, a] of links.entries()) {
        expect(a.text).toContain(guides[index].provider);
        expect(a.getAttribute("target")).toBe("_blank");
        expect(a.getAttribute("rel")).toContain("noopener");
      }
      expect(emory.text).toContain("Compare ranking methods");
      for (const disclosure of emory.querySelectorAll("details")) disclosure.remove();
      expect(emory.text).toContain("Niche · Computer science");
      expect(emory.text).toContain("Research spending alone");
      expect(emory.text).toContain("#30 of 934");
      expect(emory.text).not.toContain("#29 of 925");
      const compact = render(139658, true);
      expect(compact.querySelectorAll("details ul a")).toHaveLength(5);
      const comparison = renderToStaticMarkup(createElement(RankingDetails, { ...rankings[0], comparison: true }));
      expect(comparison).toContain("Research spending alone");
      expect(comparison).not.toContain("Publisher ranking lists");
      const guidesOnly = render(100812);
      expect(guidesOnly.querySelectorAll("ul a")).toHaveLength(4);
      expect(guidesOnly.text).not.toMatch(/Computer science|Research spending|#\d/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps different providers, exact programs and rank bands separate", () => {
    const load = buildCatalog([testEdition, { ...testEdition, provider: "Other", program: "110701",
      data: { ...data, entries: [{ ...entry, rangeEnd: 6 }] } },
      { ...testEdition, series: "programs", program: "110701", data: { rights: "link-only" } }], campuses);
    const result = load(100001, today);
    expect(result.rankings.map((r) => position(r.current))).toEqual(["#4 of 10", "#4–6 of 10"]);
    expect(result.guides).toHaveLength(1);
    expect(load(100002, today)).toEqual({ rankings: [], guides: [] });
  });

  it("never backfills a missing current result with an older rank", () => {
    const load = buildCatalog([testEdition, { ...testEdition, edition: "Prior", published: "2025-11-24",
      data: { ...data, entries: [{ ...entry, unitId: 100002 }] } }], campuses);
    expect(load(100002, today).rankings).toHaveLength(0);
    expect(load(100001, today).rankings[0].history).toHaveLength(0);
  });

  it("rejects unapproved numbers, unsafe links, duplicated versions and invalid methods", () => {
    expect(() => buildCatalog([testEdition, testEdition], campuses)).toThrow();
    for (const change of [
      { data: { ...data, rights: "link-only" } }, { data: { ...data, rights: "pending" } },
      { data: { ...data, permission: undefined } }, { source: "javascript:alert(1)" },
      { published: "2027-01-01" }, { weights: { A: 45, B: 56 } }, { program: "11" },
    ]) expect(() => buildCatalog([{ ...testEdition, ...change }], campuses)).toThrow();
  });

  it("rejects duplicate or unknown colleges and invalid positions", () => {
    for (const entries of [
      [entry, entry], [entry, { ...entry, unitId: 100002 }], [{ ...entry, unitId: 999999 }],
      [{ ...entry, rank: 11 }], [{ ...entry, rank: 0 }], [{ ...entry, rangeEnd: 3 }],
      [{ ...entry, rangeEnd: 7, tied: true }], [{ ...entry, value: 1200 }],
    ]) expect(() => buildCatalog([{ ...testEdition, data: { ...data, entries } }], campuses)).toThrow();
  });
});
