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
    expect(matchedField(school, { field: "biology" })).toBe("Biology, General");
    expect(matchedField(school, { field: "business" })).toMatch(/^Business/);
    expect(matchedField(school, { field: "!!!" })).toBeNull();
    expect(matchesFilters({ ...school, scorecard_id: null }, { field: "biology" })).toBe(false);
  });

  it("does not confuse art with liberal arts or communications with electrical engineering", () => {
    const campus = { scorecard_id: 134097 };
    for (const field of ["art", "arts"]) {
      expect(matchedField(campus, { field })).toBe("Fine and Studio Arts");
    }
    for (const field of ["communication", "communications"]) {
      expect(matchedField(campus, { field })).toBe("Radio, Television, and Digital Communication");
    }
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
      ...school, net_price_avg: null, graduation_rate: null, earnings_median_10yr: null,
      state_region: null, undergraduate_size: null, locale_type: null,
    };
    expect(matchesFilters(incomplete, {})).toBe(true);
    for (const filters of [{ net: 50000 }, { grad: 0 }, { earnings: 0 }, { size: "xs" }, { setting: "city" }, { region: "south" }] as const) {
      expect(matchesFilters(incomplete, filters)).toBe(false);
    }
  });
});
