import { deflateSync } from "node:zlib";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parse } from "next/dist/compiled/node-html-parser";
import { describe, expect, it, vi } from "vitest";
import { CollegeRankings, RankingDetails } from "@/components/colleges/college-rankings";
import { rankingsFor } from "@/lib/colleges/rankings";
import { buildCatalog, position } from "@/lib/colleges/rankings/catalog";
import editions from "@/lib/colleges/rankings/editions.json";
import { usNewsEditions } from "@/lib/colleges/rankings/usnews";
import campuses from "@/lib/colleges/discovery/campuses.json";

vi.mock("server-only", () => ({}));

describe("licensed college guide", () => {
  it("rejects unreviewed content and leaves unconfigured environments link-only", () => {
    expect(usNewsEditions(undefined)).toEqual([]);
    expect(() => usNewsEditions(deflateSync("{}").toString("base64"))).toThrow("Unreviewed");
    expect(() => usNewsEditions("not a snapshot")).toThrow();
  });

  it("requires a source page, preserves a tie outside the subset and never invents a denominator", () => {
    const entry = { unitId: 100001, rank: 7, tied: true, printedPage: 70 };
    const data = { rights: "licensed", attribution: "Sample guide", entries: [entry] };
    const display = (change: object) => buildCatalog([{ ...editions[0], series: "sample", data: { ...data, ...change } }],
      { 100001: [], 100002: [] })(100001, "2026-12-28").rankings[0];
    expect(position(display({}).current)).toBe("#7 (tie)");
    expect(() => display({ fieldSize: 5 })).toThrow();
    expect(() => display({ entries: [{ ...entry, printedPage: undefined }] })).toThrow();
    const html = renderToStaticMarkup(createElement(RankingDetails, display({})));
    expect(html).toContain("Sample guide, p. 70.");
    expect(html).not.toContain("Excel");
  });

  it.skipIf(!process.env.USNEWS_BEST_COLLEGES_2027)("checks the reviewed 250-campus release and profile displays", () => {
    const all = campuses.flatMap(({ unitId }) => {
      const rows = rankingsFor(unitId, "2026-12-28").rankings.filter(({ current }) => current.method.series.startsWith("usnews-"));
      expect(rows.filter(({ current }) => ["National Universities", "National Liberal Arts Colleges"].includes(current.method.title)).length).toBe(1);
      expect(rows.every(({ current }) => current.result.unitId === unitId && current.result.printedPage)).toBe(true);
      return rows;
    });
    expect(all.length).toBe(1008);
    expect(new Set(all.map(({ current }) => current.method.series)).size).toBe(48);
    const fsu = rankingsFor(134097, "2026-12-28").rankings.filter(({ current }) => current.method.series.startsWith("usnews-"));
    expect(fsu.length).toBe(7);
    expect(fsu[0].current.method.title).toBe("National Universities");
    expect(fsu[1].current.method.title).toBe("Public National Universities");
    expect(fsu[0].current.result.tied && fsu[1].current.result.tied).toBe(true);
    expect(fsu[1].current.fieldSize).toBeUndefined();
    expect(rankingsFor(134097, "2026-12-27").rankings.some(({ current }) => current.method.series.startsWith("usnews-"))).toBe(false);
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-28"));
    try {
      for (const compact of [true, false]) {
        const panel = parse(renderToStaticMarkup(createElement(CollegeRankings, { unitId: 134097, compact })));
        expect(panel.querySelectorAll('[data-ranking-series^="usnews-"]').length).toBe(7);
        expect(panel.text.includes("More U.S. News rankings (5)")).toBe(true);
        expect(panel.text.includes(position(fsu[0].current))).toBe(true);
        expect(panel.text.includes("Undergraduate Business / Insurance")).toBe(true);
        expect(panel.text.includes("Faculty research")).toBe(true);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
