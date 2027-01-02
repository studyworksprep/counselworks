import { describe, expect, it } from "vitest";
import { fieldMatch } from "@/lib/colleges/field-match";
import { officialSources } from "@/lib/colleges/official/manifest";
import snapshot from "@/lib/colleges/ipeds-offerings.json";

const uf = { scorecard_id: 134130 };
const emory = { scorecard_id: 139658 };
const cs = { ...officialSources.find((source) => source.id === "uf-cs")!, checkedAt: "2026-12-21T14:00:00Z" };
const computing = { title: "Computer and Information Sciences, General", exact: false };

describe("program search evidence", () => {
  it("distinguishes CS from general computing and interdisciplinary degrees for every alias", () => {
    for (const query of ["Computer Science", " CS ", "comp-sci", "compsci"]) {
      expect(fieldMatch(emory, query)).toEqual({ title: "Computer Science", exact: true });
      expect(fieldMatch(uf, query)).toEqual(computing);
      expect(fieldMatch({ scorecard_id: 121150 }, query)).toEqual({
        title: "Mathematics and Computer Science", exact: false,
      });
    }
  });

  it("prefers a campus major over a related CIP without accepting a title prefix as proof", () => {
    for (const title of ["Computer Science", "Computer Science (B.S.)", "BS in Computer Science", "BSCS"]) {
      expect(fieldMatch({ ...uf, officialFacts: [{ ...cs, title }] }, "cs")).toEqual({ title, exact: true });
    }
    for (const fact of [
      { ...cs, category: "entry" as const },
      { ...cs, unitId: emory.scorecard_id },
      { ...cs, field: undefined },
      { ...cs, title: "Computer Science Education" },
    ]) {
      expect(fieldMatch({ ...uf, officialFacts: [fact] }, "cs")).toEqual(computing);
    }
  });

  it("keeps nursing specialties, preparatory degrees and adjacent programs in broad results", () => {
    expect(fieldMatch(uf, "nursing")).toEqual({ title: "Registered Nursing/Registered Nurse", exact: true });
    expect(fieldMatch({ scorecard_id: 107512 }, "nursing")).toEqual({ title: "Adult Health Nurse/Nursing", exact: false });
    const nursing = { ...cs, unitId: 107512, field: "nursing", title: "Nursing (BSN)" };
    expect(fieldMatch({ scorecard_id: 107512, officialFacts: [nursing] }, "nursing"))
      .toEqual({ title: "Nursing (BSN)", exact: true });
    expect(fieldMatch({ scorecard_id: 102234 }, "engineering")).toEqual({ title: "Pre-Engineering", exact: false });
    expect(fieldMatch(emory, "arts")).toEqual({ title: "Art History, Criticism and Conservation", exact: false });
    expect(fieldMatch({ scorecard_id: 134097 }, "communications")).toEqual({
      title: "Digital Communication and Media/Multimedia", exact: false,
    });
  });

  it("recognizes direct federal titles, common aliases and noncontiguous words", () => {
    for (const [query, title] of [
      ["bio", "Biology/Biological Sciences, General"],
      ["biz", "Business Administration and Management, General"],
      ["econ", "Economics, General"],
      ["poli sci", "Political Science and Government, General"],
      ["electrical engineering", "Electrical and Electronics Engineering"],
      ["psych", "Psychology, General"],
      ["mechanical engineering", "Mechanical Engineering"],
    ]) {
      expect(fieldMatch(uf, query)).toEqual({ title, exact: true });
    }
    expect(fieldMatch(uf, "computer")).toEqual(computing);
    expect(fieldMatch(uf, "aeronautical engineering")?.exact).toBe(false);
    expect(fieldMatch(emory, "environmental science")).toBeNull();
  });

  it("matches every distinct profile program as exact under its reported title", () => {
    const seen = new Set<string>();
    const titles: Record<string, string> = snapshot.titles;
    for (const [id, codes] of Object.entries(snapshot.programs)) {
      for (const code of codes) {
        const title = titles[code];
        if (seen.has(title)) continue;
        expect(fieldMatch({ scorecard_id: Number(id) }, title)).toEqual({ title, exact: true });
        seen.add(title);
      }
    }
    expect(seen.size).toBe(new Set(Object.values(titles)).size);
  });

  it("requires a real search term and campus evidence", () => {
    expect(fieldMatch(uf, undefined)).toBeNull();
    expect(fieldMatch(uf, "!!!")).toBeNull();
    expect(fieldMatch({ scorecard_id: null, officialFacts: [cs] }, "CS")).toBeNull();
    expect(fieldMatch({ scorecard_id: 999999, officialFacts: [cs] }, "CS")).toBeNull();
  });
});
