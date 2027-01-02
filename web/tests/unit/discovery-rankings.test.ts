import { afterEach, describe, expect, it, vi } from "vitest";
import { rankingsFor } from "@/lib/colleges/rankings";
import { buildCatalog } from "@/lib/colleges/rankings/catalog";
import { comparisonRanks, discoveryRank, planningRanks, rankingOptions } from "@/lib/colleges/rankings/discovery";
import { liberalArts, national } from "@/lib/colleges/rankings/rank-order";
import editions from "@/lib/colleges/rankings/editions.json";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const campuses = [
  { id: "a", scorecard_id: 100001 }, { id: "b", scorecard_id: 100002 },
  { id: "c", scorecard_id: null },
];
const business = "usnews-undergraduate-business";
const specialty = "usnews-undergraduate-business-insurance";

function edition(series: string, title: string, unitId: number, tied = false) {
  return {
    ...editions[0], provider: "U.S. News & World Report", series, title,
    edition: "2027", published: "2026-09-01", verified: "2026-09-02",
    data: { rights: "licensed", attribution: "Test edition", entries: [{ unitId, rank: 7, tied, printedPage: 39 }] },
  };
}

describe("rankings for discovery and college lists", () => {
  it("shares one verified index across searches, preserves ties and never compares across groups", () => {
    const catalog = buildCatalog([
      edition(national, "National Universities", 100001, true),
      edition(liberalArts, "National Liberal Arts Colleges", 100002),
      edition(business, "Undergraduate Business", 100002),
      edition(specialty, "Undergraduate Business / Insurance", 100003),
      { ...edition(national, "Other national list", 100003), provider: "Different publisher" },
      { ...edition(national, "National Universities", 100003), edition: "2028",
        published: "2027-09-01", verified: "2027-09-02" },
    ], { 100001: [], 100002: [], 100003: [] });
    const load = vi.spyOn(rankingsFor, "licensedGroups").mockImplementation(catalog.licensedGroups);
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-01T23:59:59Z"));
    expect(rankingOptions()).toEqual({});
    expect(discoveryRank(100001)).toBeNull();
    vi.setSystemTime(new Date("2026-09-02T00:00:00Z"));
    expect(rankingOptions()).toEqual({
      overall: "National universities or liberal arts colleges",
      [national]: "National Universities",
      [liberalArts]: "National Liberal Arts Colleges",
      [business]: "Undergraduate Business",
      [specialty]: "Undergraduate Business / Insurance",
    });
    expect(discoveryRank(100001)).toEqual({
      rank: 7, tied: true, group: national, title: "National Universities",
      edition: "2027", label: "#7 (tie) · National Universities · 2027",
    });
    expect(discoveryRank(100002, "overall")?.group).toBe(liberalArts);
    expect(discoveryRank(100001, liberalArts)).toBeNull();
    expect(discoveryRank(100003)).toBeNull();
    expect(discoveryRank(100003, specialty)?.rank).toBe(7);
    expect(discoveryRank(100001, "__proto__")).toBeNull();
    expect(discoveryRank(null)).toBeNull();
    expect(discoveryRank(undefined)).toBeNull();
    expect(discoveryRank(999999)).toBeNull();
    expect(planningRanks(100002)).toEqual({
      national: null, liberalArts: discoveryRank(100002), business: discoveryRank(100002, business),
    });
    expect(comparisonRanks(campuses)).toEqual([
      { title: "National Universities", edition: "2027", positions: { a: "#7 (tie)" } },
      { title: "National Liberal Arts Colleges", edition: "2027", positions: { b: "#7" } },
      { title: "Undergraduate Business", edition: "2027", positions: { b: "#7" } },
    ]);
    expect(load).toHaveBeenCalledTimes(2);
    vi.setSystemTime(new Date("2027-09-02"));
    expect(discoveryRank(100001)).toBeNull();
    expect(discoveryRank(100003)?.edition).toBe("2028");
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("offers only reviewed categories and matches the profile exactly when configured", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-28"));
    if (!process.env.USNEWS_BEST_COLLEGES_2027) {
      expect(rankingOptions()).toEqual({});
      expect(discoveryRank(134097)).toBeNull();
      expect(comparisonRanks(campuses)).toEqual([]);
      return;
    }
    expect(Object.keys(rankingOptions())).toHaveLength(49);
    const profile = rankingsFor(134097).rankings.filter(({ current }) => current.method.series.startsWith("usnews-"));
    expect(discoveryRank(134097)).toEqual(discoveryRank(134097, national));
    expect(profile.length).toBeGreaterThan(1);
    for (const { current: { method, result } } of profile) {
      expect(discoveryRank(134097, method.series)).toMatchObject({
        rank: result.rank, tied: result.tied, group: method.series, title: method.title, edition: method.edition,
      });
    }
  });
});
