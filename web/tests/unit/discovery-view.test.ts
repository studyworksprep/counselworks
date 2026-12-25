import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DiscoveryProgress } from "@/app/(dashboard)/college-planning/sources/discovery-progress";
import { SourceReview } from "@/app/(dashboard)/college-planning/sources/source-review";
import type { DiscoverySummary } from "@/lib/colleges/discovery/types";
import type { SourceReviewRow } from "@/lib/colleges/official/types";

vi.mock("@/lib/actions/college-sources", () => ({ reviewCollegeSource: vi.fn() }));

const startedAt = "2026-12-21T13:00:00Z";
const paused: DiscoverySummary = {
  canManage: false, campuses: [], pending: [], scheduleUtc: "05:17",
  targetCount: 250, eligibleCount: 248, dailyLimit: 0, attempted: 0,
  pages: 0, candidates: 0, lastRun: null, recent: [],
};
const candidate: SourceReviewRow = {
  id: "discovery-1", unitId: 1, college: "Example", discovered: true,
  category: "major", title: "Computing", summary: "A <b>degree</b> in computing.",
  url: "https://example.edu/computing", evidence: "<script>example</script>", academicYear: null,
  status: "review", revision: "r1", checkedAt: startedAt, issue: "", reviewId: null,
  decision: null, reviewedAt: null, published: false, needsReview: true,
};

describe("staff source discovery", () => {
  it("distinguishes paused discovery from ongoing checks and a run without results", () => {
    const html = renderToStaticMarkup(createElement(DiscoveryProgress, { discovery: paused }));
    expect(html).toContain("Discovery paused");
    expect(html).toContain("Checks on existing sources continue");
    expect(html).toContain("No runs yet");
    expect(html).not.toContain("<button");
  });

  it("shows scheduled activity and per-campus outcomes without claiming publication", () => {
    const discovery: DiscoverySummary = {
      ...paused, dailyLimit: 2, attempted: 2, pages: 3, candidates: 1, lastRun: startedAt,
      recent: [
        { trigger: "scheduled", diagnostics: [], retryOn: null, college: "Example", startedAt, status: "complete", pages: 3, candidates: 1 },
        { trigger: "scheduled", diagnostics: [], retryOn: null, college: "Other", startedAt, status: "no_pages", pages: 0, candidates: 0 },
      ],
    };
    const html = renderToStaticMarkup(createElement(DiscoveryProgress, { discovery }));
    expect(html).toContain("2 of 248");
    expect(html).toContain("1 AI candidate");
    expect(html).toContain("3 pages");
    expect(html).toContain("No usable pages");
    expect(html).toContain("require counselor review");
    expect(html).not.toContain("No runs yet");
  });

  it("labels AI suggestions, escapes evidence and limits the initial review page", () => {
    const rows = Array.from({ length: 11 }, (_, i) => ({ ...candidate, id: `discovery-${i + 1}` }));
    const html = renderToStaticMarkup(createElement(SourceReview, { rows }));
    expect(html).toContain("AI candidates only");
    expect(html).toContain(">AI candidate<");
    expect(html).toContain("Needs counselor review");
    expect(html).toContain("&lt;script&gt;example&lt;/script&gt;");
    expect(html).toContain("&lt;b&gt;degree&lt;/b&gt;");
    expect(html).toContain('aria-label="Source pages"');
    expect(html).toContain('data-source="discovery-10"');
    expect(html).not.toContain('data-source="discovery-11"');
  });
});
