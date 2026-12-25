import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DiscoveryProgress } from "@/app/(dashboard)/college-planning/sources/discovery-progress";
import type { DiscoverySummary } from "@/lib/colleges/discovery/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/actions/college-discovery", () => ({
  requestCollegeDiscovery: vi.fn(), updateDiscoverySettings: vi.fn(),
}));

const startedAt = "2026-12-25T06:37:00Z";
const discovery: DiscoverySummary = {
  scheduleUtc: "06:37", canManage: true, campuses: [{ unitId: 139658, name: "Emory University" }],
  pending: [{ college: "Queued college", requestedAt: startedAt }],
  targetCount: 250, eligibleCount: 250, dailyLimit: 4, attempted: 1,
  pages: 1, candidates: 0, lastRun: startedAt,
  recent: [{
    trigger: "retry", college: "Emory University", startedAt, status: "no_facts",
    pages: 1, candidates: 0, retryOn: "2026-12-28", diagnostics: [
      { url: "https://news.emory.edu/rankings", status: "Checked", extracted: 1, accepted: 0, rejections: ["Missing edition"] },
      { url: "javascript:alert(1)", status: "Skipped", extracted: 0, accepted: 0, rejections: ["<script>unsafe</script>"] },
    ],
  }],
};

describe("discovery controls", () => {
  it("offers a separate manual search with no college selected and preserves the current schedule", () => {
    const html = renderToStaticMarkup(createElement(DiscoveryProgress, { discovery, rankings: true }));
    expect(html).toContain("Run ranking discovery");
    expect(html).toContain('value="139658"');
    expect(html).toContain('value="" selected=""');
    expect(html).toContain('value="06:37"');
    expect(html).toContain('value="4"');
    expect(html).toContain("Save settings");
    expect(html).toContain("Queued college");
  });

  it("does not offer controls or report a fallback schedule if live settings are unavailable", () => {
    const html = renderToStaticMarkup(createElement(DiscoveryProgress, { discovery, controlsError: true }));
    expect(html).not.toContain("Run now");
    expect(html).not.toContain("Save settings");
    expect(html).not.toContain("each day at");
    expect(html).toContain("Page diagnostics");
  });

  it("keeps retries and safe diagnostics available to reviewers without paid controls", () => {
    const html = renderToStaticMarkup(createElement(DiscoveryProgress, { discovery: { ...discovery, canManage: false } }));
    expect(html).not.toContain("Run now");
    expect(html).not.toContain("Save settings");
    expect(html).not.toContain('value="139658"');
    expect(html).toContain("Automatic retry");
    expect(html).toContain("2026-12-28");
    expect(html).toContain('href="https://news.emory.edu/rankings"');
    expect(html).toContain("1 extracted · 0 validated");
    expect(html).toContain("Missing edition");
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain("<script>");
  });
});
