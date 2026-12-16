import { describe, expect, it } from "vitest";
import { searchColleges } from "@/lib/colleges/catalog-search";

const catalog = [
  "Bluffton University",
  "Buffalo State University",
  "Columbia University",
  "Smith College",
  "Miami University",
  "University of Michigan-Ann Arbor",
  "University of Miami",
  "University of Florida",
  "University of Central Florida",
  "Florida International University",
  "Florida State University",
  "University of South Florida-Main Campus",
  "University of California, Los Angeles",
  "University of California-Berkeley",
  "University of Pennsylvania",
  "Massachusetts Institute of Technology",
  "The University of Texas at Austin",
  "New York University",
  "Georgia Institute of Technology-Main Campus",
  "St. John’s University-New York",
  "Universidad de Puerto Rico-Mayagüez",
].map((name, id) => ({ id, name }));

const names = (term: string) => searchColleges(catalog, term).map((c) => c.name);

describe("college catalog search", () => {
  it.each([
    [" UF ", "University of Florida"],
    ["U.C.F.", "University of Central Florida"],
    ["fiu", "Florida International University"],
    ["FSU", "Florida State University"],
    ["USF", "University of South Florida-Main Campus"],
    ["UMiami", "University of Miami"],
    ["U Miami", "University of Miami"],
    ["UCLA", "University of California, Los Angeles"],
    ["UC Berkeley", "University of California-Berkeley"],
    ["UPenn", "University of Pennsylvania"],
    ["MIT", "Massachusetts Institute of Technology"],
    ["UT Austin", "The University of Texas at Austin"],
    ["nyu", "New York University"],
    ["Georgia Tech", "Georgia Institute of Technology-Main Campus"],
    ["Saint John's", "St. John’s University-New York"],
    ["mayaguez", "Universidad de Puerto Rico-Mayagüez"],
  ])("matches %s without unrelated substring hits", (term, school) => {
    expect(names(term)).toEqual([school]);
  });

  it("prioritizes Miami for UM and preserves plausible alternatives", () => {
    expect(names("u.m.")).toEqual(["University of Miami", "University of Michigan-Ann Arbor"]);
  });

  it("prioritizes nicknames while keeping prefix matches for names like Penn", () => {
    const schools = ["Pennsylvania State University-Main Campus", "University of Pennsylvania"].map((name) => ({ name }));
    expect(searchColleges(schools, "Penn")).toEqual([schools[1], schools[0]]);
    expect(searchColleges(schools, "Penn State")).toEqual([schools[0]]);
  });

  it("ranks exact names before whole words, abbreviations and substrings", () => {
    const schools = ["East Newyork", "Newyork", "New College", "New"].map((name) => ({ name }));
    expect(searchColleges(schools, "New").map((s) => s.name)).toEqual([
      "New", "New College", "Newyork", "East Newyork",
    ]);
    expect(names("florida cen")).toEqual(["University of Central Florida"]);
    expect(names("uffto")).toEqual(["Bluffton University"]);
  });

  it("keeps every matching record and the original order for ties without modifying inputs", () => {
    const schools = Object.freeze(Array.from({ length: 45 }, (_, id) => ({ id, name: "Test University " + id })));
    expect(searchColleges(schools, "test")).toEqual(schools);
    expect(searchColleges(schools, "test university 37")[0]).toBe(schools[37]);
    expect(searchColleges(schools, "   ")).toEqual(schools);
    expect(searchColleges(schools, "!!!")).toEqual([]);
    expect(searchColleges(schools, "unknown")).toEqual([]);
  });
});
