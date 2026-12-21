import { describe, expect, it } from "vitest";
import { addPublishedDiscoveries, buildObservation, discoveryId, discoveryReviewRows, eligiblePage, recheckObservation } from "@/lib/colleges/discovery/evidence";
import { dailyLimit, discoverySummary, planSlots } from "@/lib/colleges/discovery/schedule";
import { discoveryCampuses, discoveryTargets, isDiscoveryId } from "@/lib/colleges/discovery/targets";
import type { Candidate } from "@/lib/colleges/discovery/types";
import { officialSources } from "@/lib/colleges/official/manifest";

const now = Date.UTC(2026, 11, 21);
const day = 86_400_000;
const campus = discoveryCampuses.get(139658)!;
const major: Candidate = {
  page: 0, field: "cs", category: "major", title: "Computer Science", academicYear: null,
  evidence: "Bachelor of Science in Computer Science", summary: "Computer Science is available as a BS.",
};
const page = { url: "https://catalog.emory.edu/majors", html: "<main>Current " + major.evidence + " program</main>",
  text: "Current " + major.evidence + " program", title: "Programs" };
const row = { ...buildObservation(campus, major, page, now)!, revision: "v1" };
const approval = { source_id: row.source_id, revision: row.revision, review_id: "a1",
  reviewed_at: row.checked_at, decision: "approved" as const };

describe("discovered university evidence", () => {
  it("checks the pinned campus and URL, suppresses curated pages and keeps one ID per page", () => {
    expect(isDiscoveryId(row.source_id)).toBe(true);
    expect(isDiscoveryId(discoveryId(174792, "https://csbsju.edu/"))).toBe(false);
    expect(isDiscoveryId("discover-139658-forged")).toBe(false);
    expect(eligiblePage(134130, page.url)).toBe(false);
    expect(eligiblePage(campus.unitId, "https://emory.edu.example.org/")).toBe(false);
    const curated = officialSources[0];
    expect(eligiblePage(curated.unitId, curated.url)).toBe(false);
    expect(buildObservation(campus, { ...major, evidence: "an ungrounded quote" }, page, now)).toBeNull();
    expect(buildObservation(campus, { ...major, summary: "A new summary" }, page, now)?.source_id).toBe(row.source_id);
  });

  it("gives IPEDS and CDS context while requiring approval in every category", () => {
    expect(row.issue).toContain("IPEDS reports");
    expect(row.status).toBe("review");
    const noMatch = buildObservation(campus, { ...major, field: "engineering" }, page, now);
    expect(noMatch?.issue).toContain("No exact IPEDS match");
    const award = buildObservation(campus, { ...major, category: "scholarship", field: null }, page, now);
    expect(award?.issue).toContain("Common Data Set");
    expect(award?.status).toBe("review");
    expect(discoveryReviewRows([row], [], now)[0]).toMatchObject({ needsReview: true, published: false, discovered: true, matchingField: "Computer science" });
    expect(discoveryReviewRows([row], [approval], now)[0].published).toBe(true);
    expect(discoveryReviewRows([{ ...row, revision: "v2" }], [approval], now)[0].published).toBe(false);
    expect(discoveryReviewRows([row], [{ ...approval, decision: "hidden" }], now)[0].published).toBe(false);
    expect(discoveryReviewRows([{ ...row, status: "verified" }], [], now)).toEqual([]);
  });

  it("rechecks the original context and edition and refuses redirected or missing sources", () => {
    expect(recheckObservation(row, page, now + day)).toMatchObject({ status: "review", source_version: row.source_version });
    const changed = { ...page, html: page.html.replace("Current", "Discontinued") };
    expect(recheckObservation(row, changed, now + day)?.status).toBe("changed");
    expect(recheckObservation(row, { ...page, url: campus.url })?.status).toBe("changed");
    expect(recheckObservation(row, null)?.status).toBe("unavailable");
    const datedPage = { ...page, title: "2026–27 Programs", html: "2026–27 " + page.html };
    const dated = buildObservation(campus, { ...major, academicYear: "2026–27" }, datedPage, now)!;
    expect(recheckObservation(row, { ...page, title: "Archive 2024–25" }, now)?.status).toBe("changed");
    expect(recheckObservation({ ...dated, revision: "v1" }, datedPage, now)?.status).toBe("review");
    const multipleYears = { ...datedPage, text: datedPage.text + " 2024–25" };
    expect(recheckObservation({ ...dated, revision: "v1" }, multipleYears, now)?.status).toBe("changed");
    expect(addPublishedDiscoveries(new Map(), [{ ...dated, checked_at: "2027-06-30" }], Date.UTC(2027, 6, 1)).size).toBe(0);
  });

  it("projects only approved public fields and rejects stale, future, tampered or mismatched publications", () => {
    const facts = addPublishedDiscoveries(new Map(), [row, row], now).get(campus.unitId)!;
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ field: "cs", url: page.url, checkedAt: row.checked_at });
    expect(facts[0]).not.toHaveProperty("evidence");
    expect(facts[0]).not.toHaveProperty("context_digest");
    expect(facts[0]).not.toHaveProperty("issue");
    expect(addPublishedDiscoveries(new Map(), [{ ...row, source_id: "bad" }, { ...row, title: "edited" },
      { ...row, scorecard_id: 134130 }, { ...row, source_url: "javascript:bad" }], now).size).toBe(0);
    for (const when of [now - 1, now + 31 * day]) expect(addPublishedDiscoveries(new Map(), [row], when).size).toBe(0);
  });
});

describe("discovery schedule", () => {
  it("pins the pilot, excludes the shared site and requires opt-in plus a key", () => {
    expect(discoveryCampuses.size).toBe(250);
    expect(discoveryTargets).toHaveLength(248);
    expect(new Set(discoveryTargets.map((c) => c.domain)).size).toBe(248);
    for (const c of discoveryTargets) {
      expect(c.domain.endsWith(".edu")).toBe(true);
      expect(eligiblePage(c.unitId, new URL(c.url).href), c.name).toBe(true);
    }
    for (const limit of ["0", "1.5", "whatever", "11", "-5", ""]) expect(dailyLimit(limit, "test")).toBe(0);
    expect(dailyLimit("10", "")).toBe(0);
    expect(dailyLimit("5", "test")).toBe(5);
  });

  it("uses listing order, fills from the ranked cohort, counts spent slots and rotates after 30 days", () => {
    const priority = [174792, 333, campus.unitId, 134130, campus.unitId];
    const plan = planSlots(priority, [], 3, now);
    expect(plan.map((s) => s.scorecard_id)).toEqual([campus.unitId, 134130, discoveryTargets[0].unitId]);
    expect(planSlots(priority, [plan[1]], 3, now)).toEqual([plan[0], plan[2]]);
    expect(planSlots(priority, plan, 3, now)).toEqual([]);
    const previous = discoveryTargets.map((c) => ({ scorecard_id: c.unitId, run_day: "2026-12-21", slot: 1 }));
    expect(planSlots(priority, previous, 3, now + 29 * day)).toEqual([]);
    expect(planSlots(priority, previous, 3, now + 30 * day)[0].scorecard_id).toBe(campus.unitId);
  });

  it("summarizes repeated attempts without counting them as additional campuses", () => {
    const run = { scorecard_id: campus.unitId, pages_checked: 2, candidates: 1, status: "complete" as const, started_at: row.checked_at };
    const summary = discoverySummary([run, run], 1);
    expect(summary).toMatchObject({ attempted: 1, pages: 4, candidates: 2, dailyLimit: 1, lastRun: row.checked_at });
    expect(summary.recent[0].college).toBe(campus.name);
  });
});
