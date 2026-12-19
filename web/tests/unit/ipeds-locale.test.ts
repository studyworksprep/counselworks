import { describe, expect, it } from "vitest";
import { campusSetting, citySize, settingLabel, settingVerdict } from "@/lib/colleges/ipeds-locale";

const emory = { scorecard_id: 139658, locale_type: "City" };

describe("IPEDS campus settings", () => {
  it("recognizes Emory’s large city and checks the actual size choice", () => {
    expect(settingLabel(emory)).toBe("Large city");
    expect(citySize(emory)).toBe("large_city");
    expect(settingVerdict(emory, ["big_city"])).toEqual({ status: "match", reason: "Large city campus." });
    expect(settingVerdict(emory, ["small_city"]).status).toBe("mismatch");
    expect(settingVerdict(emory, ["suburb", "big_city"]).status).toBe("match");
    expect(settingVerdict(emory, ["flexible"]).status).toBe("flexible");
  });

  it.each([
    [134130, "Midsize city", "midsize_city"], // University of Florida
    [100858, "Small city", "small_city"], // Auburn
  ] as const)("groups %s under the interview’s small or midsize city option", (id, label, size) => {
    const campus = { scorecard_id: id, locale_type: "Unknown" };
    expect(campusSetting(campus)).toBe("city");
    expect(settingLabel(campus)).toBe(label);
    expect(citySize(campus)).toBe(size);
    expect(settingVerdict(campus, ["small_city"]).status).toBe("match");
    expect(settingVerdict(campus, ["big_city"]).status).toBe("mismatch");
  });

  it.each([
    [101675, "suburb"], [110705, "suburb"], [101480, "suburb"],
    [100812, "town"], [102298, "town"], [102368, "town"],
    [101693, "rural"], [124292, "rural"], [101587, "rural"],
  ] as const)("keeps %s in the broad %s category without inferring city size", (id, category) => {
    const campus = { scorecard_id: id };
    expect(campusSetting(campus)).toBe(category);
    expect(citySize(campus)).toBeNull();
    expect(settingLabel(campus)).toBeTruthy();
    expect(settingVerdict(campus, ["big_city", "small_city"]).status).toBe("mismatch");
    if (category === "town") expect(settingVerdict(campus, ["college_town"]).status).toBe("verify");
    else expect(settingVerdict(campus, [category]).status).toBe("match");
  });

  it("does not infer college-town culture from geography or exclude a possible match", () => {
    expect(settingVerdict(emory, ["college_town"]).status).toBe("verify");
    expect(settingVerdict(emory, ["small_city", "college_town"]).status).toBe("verify");
    expect(settingVerdict(emory, ["big_city", "college_town"]).status).toBe("match");
  });

  it("uses a broad fallback without claiming an unreported city size", () => {
    const campus = { scorecard_id: 999999, locale_type: " City " };
    expect(settingLabel(campus)).toBe("City");
    expect(citySize(campus)).toBeNull();
    for (const choice of ["big_city", "small_city"]) {
      expect(settingVerdict(campus, [choice]).status).toBe("verify");
    }
    expect(settingVerdict(campus, ["big_city", "small_city"]).status).toBe("match");
    expect(settingVerdict({ locale_type: "Suburb" }, ["suburb"]).status).toBe("match");
    expect(settingVerdict({ locale_type: "Unknown" }, ["rural"]).status).toBe("unknown");
  });

  it("neither rules out nor recommends a school based on conflicting sources", () => {
    const campus = { ...emory, locale_type: "Rural" };
    expect(campusSetting(campus)).toBeNull();
    expect(citySize(campus)).toBeNull();
    expect(settingLabel(campus)).toBeNull();
    for (const choice of ["big_city", "small_city", "suburb", "rural"]) {
      expect(settingVerdict(campus, [choice]).status).toBe("verify");
    }
  });
});
