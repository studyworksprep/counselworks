import { describe, expect, it, vi } from "vitest";
import { exploreSearch, requirementStatus, searchRequirements } from "@/lib/colleges/explore-search";
import { matchesFilters, parseFilters, type StudentFilters } from "@/lib/colleges/student-filters";
import { researchBackLink, resultsHref } from "@/lib/colleges/research-links";
import { officialSources } from "@/lib/colleges/official/manifest";
import { liberalArts, national, type DiscoveryRank } from "@/lib/colleges/rankings/rank-order";
import { discoveryRank } from "@/lib/colleges/rankings/discovery";
import { scoreCollegeWithListProfile } from "@/lib/colleges/list-fit";
import { listProfile, type ListAnswer } from "@/lib/interview/list-profile";

const campus = (n: number) => ({
  id: String(n), scorecard_id: n, name: "University " + String(n).padStart(4, "0"),
  state_region: "GA", locale_type: "City", undergraduate_size: 5000, net_price_avg: 20000, graduation_rate: 0.8,
  earnings_median_10yr: n === 1 ? null : n * 1000, institution_type: "Public",
});
const all = Array.from({ length: 45 }, (_, i) => campus(i + 1));
const score = (c: ReturnType<typeof campus>) => ({
  id: c.id, score: c.scorecard_id,
  excludedReasons: c.scorecard_id === 45 ? ["Conflict"] : [],
  unverifiedRequirements: c.scorecard_id === 44 ? ["Check this"] : [],
  fitComparisons: [{ questionKey: "LIST_FIELDS", importance: "requirement", status: "match" } as const],
});
const testRank = (n: number | null, group = "overall"): DiscoveryRank | null => {
  if (n == null || n < 3) return null;
  const rank = n === 43 ? 2 : 46 - n;
  return { rank, edition: "2027", group: group === "overall" ? (n === 45 ? liberalArts : national) : group,
    title: group, label: "#" + rank, tied: rank === 2 };
};
function search(filters: StudentFilters = {}, page = 1) {
  return exploreSearch(all, "", page, filters, score, testRank, ["LIST_FIELDS"]);
}

describe("student discovery across the catalog", () => {
  it("scores the full filtered set for Best fit, preserving open schools and placing known conflicts last", () => {
    const first = search({ order: "fit" });
    expect(first.results[0].id).toBe("44");
    expect(first.total).toBe(45);
    expect(search({ order: "fit" }, 3).results.at(-1)?.id).toBe("45");
    expect(search({ requirements: "open" }).results.map((r) => r.id)).toEqual(["44"]);
    expect(search({ requirements: "conflict" }).results.map((r) => r.id)).toEqual(["45"]);
    expect(search({ order: "fit", requirements: "met" }).results[0].id).toBe("43");
    expect(search({ order: "fit", requirements: "met" }).total).toBe(43);
  });

  it("keeps ordinary search inexpensive, preserves name relevance, and places missing earnings last", () => {
    const visible = vi.fn(score), lookup = vi.fn(testRank);
    const result = exploreSearch(all, "", 2, {}, visible, lookup, []);
    expect(result.results[0].id).toBe("21");
    expect(visible).toHaveBeenCalledTimes(20);
    expect(lookup).not.toHaveBeenCalled();
    const names = [campus(1), { ...campus(2), name: "University" }];
    expect(exploreSearch(names, "University", 1, {}, score, testRank, []).results[0].id).toBe("2");
    expect(search({ order: "earnings" }).results[0].id).toBe("45");
    expect(search({ order: "earnings" }, 3).results.at(-1)?.id).toBe("1");
  });

  it("keeps ties within a category, never interleaves national lists and retains missing ranks only without a filter", () => {
    expect(search({ order: "rank", rankMax: 2 }).results.map((r) => r.id)).toEqual(["43", "44", "45"]);
    expect(search({ order: "rank" }, 3).results.slice(-2).map((r) => r.id)).toEqual(["1", "2"]);
    expect(search({ order: "rank", group: "overall" }).total).toBe(43);
    expect(search({ order: "rank", group: "usnews-subject", rankMax: 1 }).results.map((r) => r.id)).toEqual(["45"]);
    expect(search({ order: "fit", group: "usnews-subject" }).results[0]).toEqual(search({ order: "fit" }).results[0]);
    expect(exploreSearch(all, "", 1, { rankMax: 50 }, score, () => null, []).total).toBe(0);
  });

  it("preserves only valid filters across profile and comparison links", () => {
    const f = parseFilters({ field: "CS", major: "exact", small: "60", need: "95", merit: "yes", size: "midrange",
      group: national, rankMax: "100", requirements: "met", order: "fit" });
    expect(f).toMatchObject({ small: 60, need: 95, rankMax: 100, major: "exact", merit: "yes", order: "fit" });
    const link = resultsHref("New York", 2, f);
    expect(researchBackLink(link)).toEqual(link);
    expect(parseFilters({ major: "exact", small: "101", need: "1.5", merit: "maybe", rankMax: "0",
      order: "toString", requirements: "all", group: "__proto__" })).toEqual({});
  });

  it("uses supported academic merit, first-year aid and unrounded campus section shares", () => {
    const emory = campus(139658);
    expect(matchesFilters(emory, { small: 63, need: 100, merit: "yes", field: "cs", major: "exact" })).toBe(true);
    expect(matchesFilters(emory, { small: 64 })).toBe(false);
    expect(matchesFilters(campus(134130), { field: "CS", major: "exact" })).toBe(false);
    expect(matchesFilters(campus(134130), { field: "CS" })).toBe(true);
    const ufMerit = { ...officialSources.find((item) => item.id === "uf-presidential")!, checkedAt: "2026-12-01" };
    const discovered = { ...ufMerit, unitId: 1, id: "discover-1-award", field: "opportunity-merit" };
    expect(matchesFilters({ ...campus(1), officialFacts: [discovered] }, { merit: "yes" })).toBe(true);
    expect(matchesFilters({ ...campus(2), officialFacts: [discovered] }, { merit: "yes" })).toBe(false);
    for (const f of [{ small: 0 }, { need: 0 }, { merit: "yes" }] as const) {
      expect(matchesFilters(campus(1), f)).toBe(false);
    }
    for (const n of [4999, 5000, 20000, 20001]) {
      expect(matchesFilters({ ...emory, undergraduate_size: n }, { size: "midrange" })).toBe(n >= 5000 && n <= 20000);
    }
  });

  it("requires evidence for every active requirement, including a partially confirmed set of majors", () => {
    const list = listProfile([]);
    const set = (questionKey: string, options: string[], criterion: string | null) => {
      list.answers[questionKey] = { questionKey, options, criterion, importance: "requirement", unsure: false,
        text: "", answerId: questionKey, revision: 1, version: 3 } satisfies ListAnswer;
    };
    const check = (c: Parameters<typeof scoreCollegeWithListProfile>[1] = campus(139658)) =>
      requirementStatus(scoreCollegeWithListProfile(null, c, list, "GA"), searchRequirements(list));
    set("LIST_DEALBREAKERS", [], null);
    set("LIST_DIRECT_ADMIT", ["direct"], "direct_admit");
    set("LIST_CLASSES", ["flexible"], "classes");
    expect(check()).toBeNull();
    set("LIST_COST", ["compare"], "cost");
    set("LIST_REGIONS_AVOID", ["midwest"], "regions_avoid");
    expect(check()).toBe("met");
    expect(check({ ...campus(139658), net_price_avg: null })).toBe("met");
    expect(check({ ...campus(139658), state_region: "" })).toBe("open");
    set("LIST_FIELDS", ["cs", "other"], "program");
    expect(check()).toBe("open");
    expect(check({ ...campus(139658), state_region: "IL" })).toBe("conflict");
    set("LIST_FIELDS", ["cs"], "program");
    expect(check()).toBe("met");
  });

  it.runIf(!!process.env.USNEWS_BEST_COLLEGES_2027)("uses the same licensed results for search and campus display", () => {
    const schools = [campus(134097), campus(134130), campus(139658)];
    const fsu = discoveryRank(134097, national)!;
    const filtered = (rankMax: number) => exploreSearch(schools, "", 1, { group: national, rankMax, order: "rank" },
      score, discoveryRank, []).results.map((c) => c.id);
    expect(filtered(fsu.rank)).toContain("134097");
    expect(filtered(fsu.rank - 1)).not.toContain("134097");
    expect(filtered(fsu.rank)).toEqual(["139658", "134130", "134097"]);
  });
});
