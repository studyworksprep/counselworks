import { firstProgram, programsFor, supplementalMajors } from "./ipeds-programs";
import type { OfficialFact } from "./official/types";

type Campus = { scorecard_id: number | null; officialFacts?: readonly OfficialFact[] };
type FieldMatch = { title: string; exact: boolean };

const aliases = new Map<string, string>([
  ["arts", "art"],
  ["communications", "communication"],
  ["theater", "theatre"],
  ["cs", "computer science"],
  ["comp sci", "computer science"],
  ["compsci", "computer science"],
  ["bscs", "computer science"],
  ["bsn", "nursing"],
  ["bio", "biology"],
  ["biz", "business"],
  ["econ", "economics"],
  ["poli sci", "political science"],
  ["psych", "psychology"],
  ["pre med", "pre medicine"],
  ["premed", "pre medicine"],
  ["prelaw", "pre law"],
  ["entrepreneurship", "entrepreneurial"],
  ["math", "mathematics"],
]);

// Specific six-digit CIP codes for common names where the reported title
// differs. Search never treats a whole CIP family as one exact program.
const direct = new Map<string, string[]>([
  ["art", ["500701", "500702"]],
  ["communication", ["090100"]],
  ["computer science", ["110701"]],
  ["nursing", ["513801"]],
  ["pre medicine", ["511102"]],
  ["pre law", ["220001"]],
  ["theatre", ["500501"]],
  ["biology", ["260101"]],
  ["biological sciences", ["260101"]],
  ["business", ["520101", "520201"]],
  ["business administration", ["520201"]],
  ["entrepreneurial", ["520701"]],
  ["marketing", ["521401"]],
  ["political science", ["451001"]],
  ["english", ["230101"]],
  ["aerospace engineering", ["140201"]],
  ["biomedical engineering", ["140501"]],
  ["software engineering", ["140903"]],
  ["electrical engineering", ["141001"]],
  ["environmental engineering", ["141401"]],
]);

// Limit related results for ambiguous terms. A word search could return
// liberal arts for art, or electrical engineering for communications.
const relatedGroups = new Map<string, string[]>([
  ["art", ["5007", "5001", "5004"]],
  ["communication", ["0901", "0907", "0909", "0904", "0999"]],
  ["computer science", ["110101", "300801", "3016", "303901", "304801"]],
  ["nursing", ["5138", "5116"]],
  ["law", ["2200", "2201", "2202", "2299"]],
  ["pre medicine", []],
  ["pre law", []],
]);

function normalize(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// A degree label can surround a published major. Keep disciplinary qualifiers
// intact so "Computer Science Education" cannot establish "Computer Science".
function majorName(label: string) {
  const name = label
    .replace(/^(?:b ?[as]|bachelor of (?:arts|science)) (?:in )?/, "")
    .replace(/ (?:b ?[as]|bsn|bscs|major)$/, "");
  return aliases.get(name) ?? name;
}

// Only search uses this distinction. Interview requirements are evaluated
// independently in matchPrograms. Always return the actual program title.
export function fieldMatch(c: Campus, field: string | undefined): FieldMatch | null {
  const id = c.scorecard_id;
  if (!field || id == null) return null;
  const raw = normalize(field);
  if (!raw) return null;
  const query = aliases.get(raw) ?? raw;
  const codes = direct.get(query);
  const program = codes && firstProgram(id, codes);
  if (program) return { title: program, exact: true };

  const group = relatedGroups.get(query);
  if (group) {
    const majors = supplementalMajors(id, c.officialFacts);
    const major = majors.find(({ title }) => majorName(normalize(title)) === query);
    if (major) return { title: major.title, exact: true };
    const related = firstProgram(id, group)
      ?? majors.find(({ title }) => normalize(title).startsWith(query + " "))?.title;
    return related ? { title: related, exact: false } : null;
  }

  const programs = programsFor(id, c.officialFacts);
  // Preserve profile links even where one title is a prefix of another.
  if (programs.includes(field)) return { title: field, exact: true };
  const terms = query.split(" ");
  let prefix: string | undefined;
  let related: string | undefined;
  for (const title of programs) {
    const label = normalize(title);
    if (label === query || label === query + " general" || majorName(label) === query) {
      return { title, exact: true };
    }
    if (!prefix && label.startsWith(query + " ")) prefix = title;
    // Federal labels may separate search terms with other descriptors.
    if (!related && terms.every((term) => (" " + label).includes(" " + term))) related = title;
  }
  const title = prefix ?? related;
  return title ? { title, exact: false } : null;
}
