import { describe, expect, it } from "vitest";
import { similarColleges } from "@/lib/colleges/similar";
import { pairHref, profileHref, researchBackLink, researchField, researchProgram, resultsHref, similarHref } from "@/lib/colleges/research-links";

const school: Parameters<typeof similarColleges>[0] = {
  id: "source", name: "Source", undergraduate_size: 8000, acceptance_rate: 0.2, graduation_rate: 0.85,
  state_region: "FL", locale_type: "City", institution_type: "Public", net_price_avg: 22000,
  scorecard_synced_at: "2026-12-01", scorecard_id: null,
  namedByStudent: false, score: 0, fieldEvidence: null,
  excludedReasons: [], unverifiedRequirements: [],
};
const price = { ...school, id: "price", name: "Price", net_price_avg: 21000 };
const setting = { ...school, id: "setting", name: "Setting", locale_type: "Town" };
const rate = { ...school, id: "rate", name: "Rate", acceptance_rate: 0.25 };

describe("similar colleges", () => {
  it("offers three distinct, grounded contrasts and only one slot per campus", () => {
    const dual = { ...setting, acceptance_rate: 0.4 };
    const choices = similarColleges(school, [dual, price, rate, price, school]);
    expect(choices.map(({ label, difference }) => [label, difference])).toEqual([
      ["Lower average net price", "$21,000 vs. $22,000"],
      ["Higher admit rate", "25% vs. 20%"],
      ["Different setting", "Town vs. City"],
    ]);
    expect(choices.every(({ shared }) => shared.length >= 2)).toBe(true);
    expect(new Set(choices.map((o) => o.college.id)).size).toBe(3);
    expect(similarColleges(school, [rate, price, dual])).toEqual(choices);
  });

  it("ignores marginal differences, absent evidence, unknown settings and unrelated schools", () => {
    expect(similarColleges(school, [
      { ...rate, acceptance_rate: 0.249 }, { ...price, net_price_avg: 21001 },
      { ...setting, locale_type: "Unknown" }, { ...setting, locale_type: null },
      { ...price, net_price_avg: null }, { ...rate, acceptance_rate: null },
      { ...price, score: 100, state_region: "CA", undergraduate_size: 100, locale_type: null,
        acceptance_rate: null, institution_type: null, graduation_rate: 0.84 },
    ])).toEqual([]);
    expect(similarColleges({ ...school, net_price_avg: null, acceptance_rate: null, locale_type: null },
      [price, rate, setting])).toEqual([]);
  });

  it("does not tout lower public prices across states or when the family lives elsewhere", () => {
    expect(similarColleges(school, [{ ...price, state_region: "GA" }])).toEqual([]);
    expect(similarColleges(school, [price], undefined, "Georgia")).toEqual([]);
    expect(similarColleges(school, [price], undefined, "Florida")).toHaveLength(1);
  });

  it("respects exclusions and keeps a strong peer first even with an open question", () => {
    const unknown = { ...price, score: 80, unverifiedRequirements: ["Check travel time."] };
    const data = similarColleges(school, [
      { ...price, id: "named", namedByStudent: true }, { ...rate, id: "no-sync", scorecard_synced_at: null },
      { ...setting, id: "conflict", excludedReasons: ["Ruled out"] }, unknown, rate,
    ]);
    expect(data.map(({ college }) => college.id)).toEqual(["price", "rate"]);
    expect(data[0].college.unverifiedRequirements).toEqual(["Check travel time."]);
    const peers = [rate, { ...rate, id: "r2" }, { ...rate, id: "r3" }];
    expect(similarColleges(school, [unknown, ...peers])[0].college.id).toBe("price");
  });

  it("preserves distinct contrasts and stable ordering when missing evidence changes", () => {
    const pending = { unverifiedRequirements: ["Confirm the in-state requirement."] };
    const picks = similarColleges(school, [
      { ...setting, ...pending }, { ...rate, ...pending }, price, { ...price, id: "price2" },
    ]);
    expect(picks).toHaveLength(3);
    const complete = similarColleges(school, [price, rate, setting, { ...price, id: "price2" }]);
    expect(picks.map((p) => p.college.id)).toEqual(complete.map((p) => p.college.id));
    expect(picks.map((p) => p.college.unverifiedRequirements.length)).toEqual([0, 1, 1]);
  });

  it("favors academic similarities over a shared location alone and respects the student's preferences", () => {
    const local = { ...rate, id: "a", graduation_rate: 0.4, undergraduate_size: 35000 };
    const peer = { ...rate, id: "b", state_region: "NY" };
    expect(similarColleges(school, [local, peer])[0].college.id).toBe("b");
    const favorite = { ...rate, id: "c", score: 14 };
    expect(similarColleges(school, [rate, favorite])[0].college.id).toBe("c");
  });

  it("preserves a searched field when available and keeps a past degree separate from admission", () => {
    const uf = { ...school, scorecard_id: 134130 };
    const second = { ...price, scorecard_id: 134097, unverifiedRequirements: ["Confirm direct entry."] };
    const result = similarColleges(uf, [second, { ...rate, scorecard_id: 100654 }], "nursing");
    expect(result).toHaveLength(1);
    expect(result[0].shared[0]).toContain("Nursing");
    expect(result[0].college.unverifiedRequirements).toEqual(["Confirm direct entry."]);
  });

  it("retains the exact program constraint in similar results", () => {
    const emory = { ...school, scorecard_id: 139658 };
    const uf = { ...price, scorecard_id: 134130 };
    expect(similarColleges(emory, [uf], "CS")).toHaveLength(1);
    expect(similarColleges(emory, [uf], "CS", null, "exact")).toEqual([]);
  });

  it("preserves the search, selection and similar panel through a pair comparison", () => {
    const one = "00000000-0000-0000-0000-000000000001";
    const two = "00000000-0000-0000-0000-000000000002";
    const search = resultsHref("Miami", 3, { field: "nursing", major: "exact", size: "large" });
    const panel = similarHref(one, search);
    expect(researchField(panel)).toBe("nursing");
    expect(researchProgram(panel)).toEqual({ field: "nursing", major: "exact" });
    const nextPanel = researchBackLink(similarHref(two, panel));
    expect(nextPanel).toBe(similarHref(two, search));
    expect(researchField(nextPanel)).toBe("nursing");
    const pair = new URL(pairHref(one, two, panel), "https://example.org");
    expect(pair.searchParams.get("ids")).toBe(one + "," + two);
    expect(researchBackLink(pair.searchParams.get("from")!, false)).toBe(panel);
    const profile = new URL(profileHref(two, panel), "https://example.org");
    expect(researchBackLink(profile.searchParams.get("from")!)).toBe(panel);
    expect(researchBackLink(similarHref(one, "//evil.invalid"))).toBe(similarHref(one, "/student-explore"));
    expect(researchBackLink(similarHref(one, similarHref(two, panel)))).toBe(similarHref(one, "/student-explore"));
  });
});
