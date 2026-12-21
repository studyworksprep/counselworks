// Server-side only. One positive PBACHL record per campus and six-digit CIP,
// including programs with no graduates. See docs/IPEDS_REFRESH.md.
import type { ListAnswer } from "../interview/list-profile";
import type { OfficialFact } from "./official/types";
import snapshot from "./ipeds-offerings.json";

const titles: Record<string, string> = snapshot.titles;
const programs: Record<string, string[]> = snapshot.programs;
export const PROGRAM_YEAR = `${snapshot.year - 1}–${String(snapshot.year).slice(-2)}`;
export const DIRECTORY_YEAR = snapshot.year;

function codesFor(id: number | null | undefined) {
  return id ? programs[id] ?? [] : [];
}

export function programsFor(id: number | null | undefined, facts?: readonly OfficialFact[]): string[] {
  const labels = new Set(codesFor(id).map((code) => titles[code]));
  for (const fact of supplementalMajors(id, facts)) labels.add(fact.title);
  return [...labels];
}

// Exact codes for specific choices. A broad choice can also match a CIP
// family, with a representative program named explicitly in the result.
// General computing, environmental studies and allied health do not establish
// computer science, environmental science or a nursing degree respectively.
const choices = new Map<string, string[]>([
  ["cs", ["110701"]],
  ["engineering", ["140101", "14"]],
  ["business", ["520101", "520201", "521301", "5202", "5203", "5207", "5208", "5211", "5214"]],
  ["biology", ["260101", "511102"]],
  ["nursing", ["513801"]],
  ["psychology", ["420101", "261501", "42", "2615"]],
  ["economics", ["450601", "4506"]],
  ["politics", ["451001", "220001", "4510"]],
  ["physical_science", ["270101", "400801", "400501", "2701", "2703", "4008", "4005"]],
  ["environment", ["030104"]],
  ["humanities", ["230101", "540101", "380101", "2314", "5401", "3801"]],
  ["communications", ["090100", "090401", "0901", "0904", "090702", "090900"]],
  ["visual_arts", ["500701", "500702", "5004", "5007", "5002", "500605"]],
  ["performing_arts", ["500901", "500501", "500301", "5009", "5005", "5003"]],
  ["education", ["130101", "13"]],
]);

// Preparatory, historical and adjacent courses of study can be useful
// search results without meeting a requirement for the discipline itself.
const relatedOnly = new Set([
  "140102", // Pre-Engineering
  "143701", // Operations Research
  "500703", // Art History, Criticism and Conservation
  "500505", // Theatre Literature, History and Criticism
  "422814", // Applied Behavior Analysis
]);

// Search can use broader prefixes than the interview. Always show the
// actual program, never substitute the student's search text for its title.
export function firstProgram(id: number | null | undefined, prefixes: readonly string[], exclude?: ReadonlySet<string>) {
  const codes = codesFor(id);
  for (const prefix of prefixes) {
    const code = codes.find((candidate) => candidate.startsWith(prefix) && !exclude?.has(candidate));
    if (code) return titles[code];
  }
  return null;
}

// Only published campus facts enter this module. A university page can fill
// a missing field. Multiple sources for one field still represent one choice.
export function supplementalMajors(id: number | null | undefined, facts?: readonly OfficialFact[]) {
  if (!id || !facts?.length) return [];
  return facts.filter((fact) => {
    if (fact.unitId !== id || fact.category !== "major" || !fact.field || !fact.title.trim()) return false;
    const prefixes = choices.get(fact.field);
    return prefixes && !firstProgram(id, prefixes, relatedOnly);
  });
}

export function matchPrograms(answer: Pick<ListAnswer, "options" | "unsure"> | undefined, id: number | null | undefined, facts?: readonly OfficialFact[]) {
  const reported: string[] = [];
  const official: string[] = [];
  const unresolved: string[] = [];
  if (answer && !answer.unsure) {
    const extra = supplementalMajors(id, facts);
    for (const choice of answer.options) {
      const program = firstProgram(id, choices.get(choice) ?? [], relatedOnly);
      const university = extra.find((fact) => fact.field === choice);
      if (program) reported.push(program);
      else if (university) official.push(university.title);
      else unresolved.push(choice);
    }
  }
  return { reported, official, unresolved, count: reported.length + official.length };
}
