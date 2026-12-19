import { describe, expect, it } from "vitest";
import { fieldsFor } from "@/lib/colleges/research";
import { programsFor, PROGRAM_YEAR } from "@/lib/colleges/ipeds-programs";
import { matchedField } from "@/lib/colleges/student-filters";
import historical from "@/lib/colleges/college-research-data.json";
import snapshot from "@/lib/colleges/ipeds-offerings.json";

describe("IPEDS bachelor's programs", () => {
  it("covers the catalog once per campus and program, without rollups or missing titles", () => {
    const roster = Object.keys(historical.bySchool).sort();
    expect(Object.keys(snapshot.programs).sort()).toEqual(roster);
    expect(Object.keys(snapshot.locales).sort()).toEqual(roster);
    const titles: Record<string, string> = snapshot.titles;
    const programs = Object.values(snapshot.programs);
    expect(programs.every((codes) => codes.length && new Set(codes).size === codes.length)).toBe(true);
    const all = programs.flat();
    expect(all).toHaveLength(73820);
    expect(new Set(all).size).toBe(1224);
    expect(all.every((code) => /^\d{6}$/.test(code) && titles[code]?.trim())).toBe(true);
    expect(programs.reduce((total, codes) => total + new Set(codes.map((code) => code.slice(0, 4))).size, 0)).toBe(58055);
    expect(PROGRAM_YEAR).toBe("2024–25");
  });

  it("distinguishes programs offered with zero graduates from historical completions", () => {
    expect(fieldsFor(160755)).not.toContain("Computer Science");
    expect(programsFor(160755)).toContain("Computer Science");
    expect(programsFor(139658)).toHaveLength(70);
    expect(programsFor(139658)).toContain("Computer Science");
    expect(programsFor(null)).toEqual([]);
    expect(programsFor(999999)).toEqual([]);
  });

  it("lets students search each program from a profile without substituting a different title", () => {
    const tested = new Set<string>();
    for (const id of Object.keys(snapshot.programs).map(Number)) {
      for (const title of programsFor(id)) {
        if (tested.has(title)) continue;
        expect(title.length).toBeLessThanOrEqual(100);
        expect(matchedField({ scorecard_id: id }, { field: title }), String(id)).toBe(title);
        tested.add(title);
      }
    }
    expect(tested.size).toBe(new Set(Object.values(snapshot.titles)).size);
  });
});
