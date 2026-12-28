import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { withGuideComparison } from "@/app/(dashboard)/college-planning/sources/guide-comparison";
import { SourceReview } from "@/app/(dashboard)/college-planning/sources/source-review";
import type { SourceReviewRow } from "@/lib/colleges/official/types";
import type { RankingDetail } from "@/lib/colleges/rankings/claims";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/actions/college-sources", () => ({ reviewCollegeSource: vi.fn() }));
vi.mock("@/lib/colleges/rankings", () => ({
  rankingsFor: (unitId: number) => ({
    rankings: [
      guide("National Universities", 42, true), guide("Public National Universities", 17),
      guide("Undergraduate Business", 36), guide("Undergraduate Business / Insurance", 2),
      guide("Undergraduate Nursing", 10), guide("Social Mobility / National Universities", 4),
      guide("National Universities", 11, false, "2026"),
      ...(unitId === 100003 ? [guide("National Liberal Arts Colleges", 22), guide("National Universities", 37)]
        .map(({ current }) => ({ current: { ...current, result: { ...current.result, unitId } } })) : []),
    ],
  }),
}));

function guide(title: string, rank: number, tied = false, edition = "2027") {
  return { current: {
    method: { title, provider: "U.S. News & World Report", edition },
    result: { unitId: 100001, rank, tied }, fieldSize: 100,
  } };
}
function row(patch: Partial<RankingDetail> = {}): SourceReviewRow {
  return {
    id: "candidate", unitId: 100001, college: "Example", category: "ranking",
    title: "U.S. News · 2027 · National Universities", summary: "National universities",
    url: "https://example.edu/news", status: "review", issue: "Check the source.",
    revision: "1", evidence: "Example was ranked No. 42.", academicYear: null, decision: null,
    checkedAt: null, reviewId: null, reviewedAt: null, published: false, needsReview: true,
    ranking: { provider: "usnews", edition: 2027, category: "National Universities",
      group: "All national universities", program: null, value: "#42", tied: null, ...patch },
  };
}

describe("university announcements in staff review", () => {
  it("compares one exact result without treating a missing tie as a disagreement", () => {
    expect(withGuideComparison(row()).guide).toEqual({
      title: "National Universities", position: "#42 (tie) of 100", conflict: false,
    });
    expect(withGuideComparison(row({ category: "Best Colleges", group: "Overall" })).guide?.conflict).toBe(false);
    const publicResult = { category: "Public Universities", group: "Public universities", value: "#17" };
    expect(withGuideComparison(row(publicResult)).guide?.conflict).toBe(false);
    expect(withGuideComparison(row({ ...publicResult, tied: true })).guide?.conflict).toBe(true);
    expect(withGuideComparison(row({ category: "Social Mobility", value: "#4" })).guide?.conflict).toBe(false);
    const business = { category: "Undergraduate Business", group: "undergraduate business programs", program: "Business" };
    expect(withGuideComparison(row({ ...business, value: "#36" })).guide?.conflict).toBe(false);
    expect(withGuideComparison(row({ ...business, program: "Insurance" })).guide).toBeUndefined();
  });

  it("skips ambiguous, stale or noncomparable evidence", () => {
    for (const change of [
      { category: "Best Value" }, { group: "Public universities" }, { edition: 2026 },
      { provider: "niche" as const }, { program: "Nursing" }, { value: "Listed" },
    ]) expect(withGuideComparison(row(change)).guide).toBeUndefined();
    expect(withGuideComparison({ ...row(), status: "expired" }).guide).toBeUndefined();
    expect(withGuideComparison({ ...row(), unitId: 100002 }).guide).toBeUndefined();
    const ambiguous = { ...row({ category: "Best Colleges", group: "Overall" }), unitId: 100003 };
    expect(withGuideComparison(ambiguous).guide).toBeUndefined();
  });

  it("flags disagreements for staff without altering the evidence or the link decision", () => {
    const original = row({ value: "#17" });
    const flagged = withGuideComparison(original);
    expect(flagged).toMatchObject(original);
    expect(flagged.guide?.conflict).toBe(true);
    const html = renderToStaticMarkup(createElement(SourceReview, { rows: [flagged] }));
    expect(html).toContain("Ranking conflicts");
    expect(html).toContain("Ranking conflict.");
    expect(html).toContain("#42 (tie)");
    expect(html).toContain("Approve link");
    const match = renderToStaticMarkup(createElement(SourceReview, { rows: [withGuideComparison(row())] }));
    expect(match).not.toContain("Ranking conflicts");
    expect(match).toContain("Rank matches the guide.");
  });
});
