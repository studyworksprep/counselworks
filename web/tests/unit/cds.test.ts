import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CdsFacts, ClassSizes, FirstYearAid } from "@/components/colleges/cds-facts";
import { aidEvidence, cdsFor, classEvidence, sectionShares } from "@/lib/colleges/cds";
import snapshot from "@/lib/colleges/cds-data.json";
import ipeds from "@/lib/colleges/ipeds-offerings.json";

const report = { edition: 2025, source: "https://example.edu" };

describe("Common Data Set campus evidence", () => {
  it("matches a single IPEDS campus and keeps each measure's own edition", () => {
    expect(cdsFor(null)).toBeUndefined();
    expect(cdsFor(999999)).toBeUndefined();
    const emory = cdsFor(139658)!;
    expect(sectionShares(emory.classes!.counts)).toMatchObject({ small: "63.4%", large: "11.7%", total: 1427, under20: 905, atLeast50: 167 });
    expect(emory.aid).toMatchObject({ cohort: 1443, needMet: 100, needGrant: 66428, nonNeedCount: 93, nonNeedGrant: 24314 });
    expect(cdsFor(134130)?.aid).toMatchObject({ year: 2024, edition: 2025, estimated: false, cohort: 7475 });
    expect(cdsFor(135726)?.aid?.nonNeedCount).toBe(948);
    expect(cdsFor(134097)?.aid?.needGrant).toBe(15326);
    expect(cdsFor(166027)?.classes?.edition).toBe(2025);
    expect(cdsFor(166027)?.aid?.edition).toBe(2024);
  });

  it("validates every public section count, aid range, link and catalog ID", () => {
    let classes = 0, aid = 0;
    for (const id of Object.keys(snapshot)) {
      expect(Object.hasOwn(ipeds.programs, id)).toBe(true);
      const row = cdsFor(Number(id))!;
      for (const report of [row.classes, row.aid]) {
        if (!report) continue;
        expect(report.source).toMatch(/^https:\/\/(www\.quadfile\.org\/schools\/[a-z0-9-]+\/20\d\d-\d\d$|[a-z.-]+\.edu\/)/);
        expect(report.edition).toBeGreaterThanOrEqual(2024);
      }
      if (row.classes) {
        classes++;
        expect(row.classes.counts).toHaveLength(7);
        expect(row.classes.counts.every(n => Number.isInteger(n) && n >= 0)).toBe(true);
        expect(sectionShares(row.classes.counts).total).toBeGreaterThan(0);
      }
      if (row.aid) {
        aid++;
        const a = row.aid;
        expect(a.cohort).toBeGreaterThan(0);
        expect(a.needMet ?? 0).toBeGreaterThanOrEqual(0);
        expect(a.needMet ?? 0).toBeLessThanOrEqual(100);
        expect(a.nonNeedCount ?? 0).toBeLessThanOrEqual(a.cohort);
        if (a.nonNeedGrant || a.academic) expect(a.nonNeedCount).toBeGreaterThan(0);
      }
    }
    expect([Object.keys(snapshot).length, classes, aid]).toEqual([529, 493, 378]);
  });

  it("checks both tails and uses counts before rounding", () => {
    const status = (counts: number[], pick = "mix") => classEvidence({ ...report, counts }, pick, false)?.status;
    expect(status([10, 10, 75, 0, 0, 4, 1])).toBe("match");
    expect(status([10, 9, 76, 0, 0, 4, 1])).toBe("verify");
    expect(status([100, 1900, 7501, 0, 0, 498, 1])).toBe("verify");
    expect(status([25, 25, 50, 0, 0, 0, 0], "small")).toBe("verify");
    expect(status([25, 26, 49, 0, 0, 0, 0], "small")).toBe("match");
    const nearFull = { ...report, cohort: 300, needMet: 99.99 };
    expect(aidEvidence(nearFull, "need_aid", false, 35000)?.status).toBe("verify");
    expect(aidEvidence(nearFull, "need_aid", false, 19000)?.status).toBe("match");
    expect(aidEvidence(nearFull, "need_aid", true, 19000)?.status).toBe("verify");
    expect(aidEvidence({ ...report, cohort: 300, nonNeedCount: 100 }, "merit", false)).toBeNull();
    expect(aidEvidence({ ...report, cohort: 300, nonNeedCount: 0, academic: true }, "merit", false)).toBeNull();
  });

  it("discloses sources and caveats without empty section cards", () => {
    const html = (unitId: number | null, compact = false) => renderToStaticMarkup(createElement(CdsFacts, {unitId, compact}));
    expect(html(null)).toBe("");
    expect(html(139658)).toContain("2025–26 (estimated)");
    expect(html(134130)).toContain("First-year aid · 2024–25");
    expect(html(166027, true)).toContain("CC BY 4.0");
    expect(html(166027)).toContain("prior-year figures");
    expect(html(166683)).not.toContain("Aid details and source");
    expect(renderToStaticMarkup(createElement(ClassSizes, { unitId: null }))).toBe("—");
    expect(renderToStaticMarkup(createElement(FirstYearAid, { unitId: null }))).toBe("—");
  });
});
