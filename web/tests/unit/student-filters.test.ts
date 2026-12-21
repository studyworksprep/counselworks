import { describe, expect, it } from "vitest";
import { filterParams, matchedField, matchesFilters, parseFilters } from "@/lib/colleges/student-filters";

const school = {
  scorecard_id: 134130,
  state_region: "FL",
  locale_type: "City",
  undergraduate_size: 5000,
  net_price_avg: 17800,
  graduation_rate: 0.83,
  earnings_median_10yr: 60000,
};

describe("student college filters", () => {
  it("round-trips only valid filters, including zero and the first of repeated values", () => {
    const filters = parseFilters({
      field: ["  biology ", "business"], q: "U", page: "3",
      region: "south", setting: "city", size: "medium", grad: "83", net: "0", earnings: "",
    });
    expect(filterParams(filters)).toEqual({
      field: "biology", region: "south", setting: "city", size: "medium", grad: "83", net: "0",
    });
    expect(parseFilters(filterParams(filters))).toEqual(filters);
    expect(parseFilters({
      region: "constructor", setting: "__proto__", field: [], size: "xlarge",
      grad: "101", net: "-1", earnings: "5000junk",
    })).toEqual({});
  });

  it("returns the actual federal field label for both a keyword and an alias", () => {
    for (const field of ["Computer science", " CS ", "comp sci"]) {
      expect(matchedField(school, { field })).toBe("Computer and Information Sciences, General");
    }
    expect(matchedField(school, { field: "biology" })).toBe("Biology/Biological Sciences, General");
    expect(matchedField(school, { field: "business" })).toMatch(/^Business/);
    expect(matchedField(school, { field: "!!!" })).toBeNull();
    expect(matchesFilters({ ...school, scorecard_id: null }, { field: "biology" })).toBe(false);
  });

  it("does not confuse art with liberal arts or communications with electrical engineering", () => {
    const campus = { scorecard_id: 134097 };
    for (const field of ["art", "arts"]) {
      expect(matchedField(campus, { field })).toBe("Fine/Studio Arts, General");
    }
    for (const field of ["communication", "communications"]) {
      expect(matchedField(campus, { field })).toBe("Digital Communication and Media/Multimedia");
    }
  });

  it("finds programs without graduates and prefers specific titles for aliases", () => {
    expect(matchedField({ scorecard_id: 160755 }, { field: "CS" })).toBe("Computer Science");
    expect(matchedField({ scorecard_id: 139658 }, { field: "comp sci" })).toBe("Computer Science");
    expect(matchedField(school, { field: "nursing" })).toBe("Registered Nursing/Registered Nurse");
    expect(matchedField(school, { field: "pre med" })).toBeNull();
    expect(matchedField({ scorecard_id: 100751 }, { field: "premed" })).toBe("Pre-Medicine/Pre-Medical Studies");
  });

  it("accepts individual city sizes while keeping existing city searches broad", () => {
    for (const [scorecard_id, size] of [[139658, "large_city"], [134130, "midsize_city"], [100858, "small_city"]] as const) {
      const campus = { ...school, scorecard_id, locale_type: null };
      expect(matchesFilters(campus, { setting: "city" })).toBe(true);
      expect(matchesFilters(campus, { setting: size })).toBe(true);
      expect(filterParams(parseFilters({ setting: size }))).toEqual({ setting: size });
    }
    expect(matchesFilters(school, { setting: "large_city" })).toBe(false);
    expect(matchesFilters({ ...school, scorecard_id: null }, { setting: "midsize_city" })).toBe(false);
    expect(matchesFilters({ ...school, locale_type: "Rural" }, { setting: "rural" })).toBe(false);
  });

  it("combines all dimensions and includes the threshold itself", () => {
    const filters = parseFilters({
      field: "biology", region: "south", setting: "city", size: "medium",
      grad: "83", net: "17800", earnings: "60000",
    });
    expect(matchesFilters(school, filters)).toBe(true);
    for (const difference of [
      { net_price_avg: 17801 }, { graduation_rate: 0.8299 }, { earnings_median_10yr: 59999 },
      { undergraduate_size: 4999 }, { undergraduate_size: 15000 }, { locale_type: "Town" },
      { state_region: "TX" }, { scorecard_id: null },
    ]) {
      expect(matchesFilters({ ...school, ...difference }, filters)).toBe(false);
    }
  });

  it("uses interview regions and includes DC and territories", () => {
    expect(matchesFilters({ ...school, state_region: "DC" }, { region: "mid_atlantic" })).toBe(true);
    for (const state_region of ["PR", "GU", "VI"]) {
      expect(matchesFilters({ ...school, state_region }, { region: "territories" })).toBe(true);
    }
  });

  it("includes incomplete records until the missing measurement is requested", () => {
    const incomplete = {
      ...school, scorecard_id: null, net_price_avg: null, graduation_rate: null, earnings_median_10yr: null,
      state_region: null, undergraduate_size: null, locale_type: null,
    };
    expect(matchesFilters(incomplete, {})).toBe(true);
    for (const filters of [{ net: 50000 }, { grad: 0 }, { earnings: 0 }, { size: "xs" }, { setting: "city" }, { region: "south" }] as const) {
      expect(matchesFilters(incomplete, filters)).toBe(false);
    }
  });
});
