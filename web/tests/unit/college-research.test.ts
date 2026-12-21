import { describe, expect, it } from "vitest";
import { comparisonIds, profileHref, researchBackLink, resultsHref } from "@/lib/colleges/research-links";
import { calculatorFor, fieldsFor, websiteFor } from "@/lib/colleges/research";
import { programsFor } from "@/lib/colleges/ipeds-programs";
import { officialSources } from "@/lib/colleges/official/manifest";
import { matchedField } from "@/lib/colleges/student-filters";
import snapshot from "@/lib/colleges/college-research-data.json";

describe("student college research", () => {
  const ids = [1, 2, 3, 4, 5].map((n) => "00000000-0000-0000-0000-00000000000" + n);
  it("accepts two through four unique colleges and rejects partial or malformed comparisons", () => {
    for (const length of [2, 3, 4]) {
      const picks = ids.slice(0, length);
      expect(comparisonIds(picks.join(","))).toEqual(picks);
    }
    for (const value of [undefined, ids[0], ids.join(","), ids.slice(0, 2), ids[0] + "," + ids[0], ids[0] + ",bad"]) {
      expect(comparisonIds(value)).toEqual([]);
    }
  });

  it("preserves filters and page across profiles without forwarding arbitrary links", () => {
    const url = resultsHref("New York", 2, { field: "Arts & science", region: "mid_atlantic", net: 23000 });
    expect(researchBackLink(url)).toBe(url);
    expect(researchBackLink("/student-colleges?tab=saved")).toBe("/student-colleges?tab=saved");
    for (const value of ["//external.invalid", "/student-explore/../dashboard", "/student-colleges/evil", "javascript:alert(1)", ["bad"]]) {
      expect(researchBackLink(value)).toBe("/student-explore");
    }
    const compare = "/student-explore/compare?ids=" + ids.slice(0, 2).join(",") + "&from=" + encodeURIComponent(url) + "&field=biology";
    expect(researchBackLink(compare)).toBe(compare);
    const profile = profileHref(ids[0], url);
    expect(researchBackLink(profile, false)).toBe(profile);
    expect(researchBackLink(profileHref(ids[0], "//bad.invalid"))).toBe(profileHref(ids[0]));
    expect(researchBackLink(profileHref(ids[0], profile))).toBe(profileHref(ids[0]));
  });

  it("shows a published campus major ahead of a related federal label in search and comparisons", () => {
    const cs = { ...officialSources.find((fact) => fact.id === "uf-cs")!, checkedAt: "2026-12-21T14:00:00Z" };
    const uf = { scorecard_id: 134130, officialFacts: [cs, cs] };
    for (const field of ["CS", "computer science", "comp sci"]) {
      expect(matchedField(uf, { field })).toBe("Computer Science");
    }
    expect(programsFor(uf.scorecard_id, uf.officialFacts).filter((t) => t === "Computer Science")).toHaveLength(1);
    expect(matchedField({ ...uf, officialFacts: [{ ...cs, category: "entry" }] }, { field: "CS" }))
      .toBe("Computer and Information Sciences, General");
    expect(matchedField({ ...uf, scorecard_id: 999999 }, { field: "CS" })).toBeNull();
    expect(matchedField({ ...uf, scorecard_id: null }, { field: "computer" })).toBeNull();
  });

  it("keeps school records distinct, reports gaps honestly and only links to HTTPS resources", () => {
    expect(Object.keys(snapshot.bySchool)).toHaveLength(1400);
    for (const [id, codes] of Object.entries(snapshot.bySchool)) {
      const labels = fieldsFor(Number(id));
      expect(labels.length).toBeGreaterThan(0);
      expect(labels).toHaveLength(codes.length);
      expect(new Set(codes).size).toBe(codes.length);
    }
    for (const code of ["3201", "3301", "3401", "3601", "5301", "5302"]) {
      expect(snapshot.fields).not.toHaveProperty(code);
    }
    for (const id of Object.keys(snapshot.calculators)) {
      expect(calculatorFor(Number(id))).toMatch(/^https:\/\//);
    }
    expect(fieldsFor(null)).toEqual([]);
    expect(calculatorFor(null)).toBeNull();
    expect(calculatorFor(134130)).toBe("https://npc.collegeboard.org/app/ufl");
    expect(websiteFor("https://ufl.edu")).toBe("https://ufl.edu/");
    for (const value of ["javascript:alert(1)", "https://example.org@bad.invalid", "http://example.org", "https://127.0.0.1"]) {
      expect(websiteFor(value)).toBeNull();
    }
  });
});
