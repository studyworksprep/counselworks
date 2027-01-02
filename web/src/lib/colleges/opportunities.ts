import type { ListAnswer } from "../interview/list-profile";
import type { OfficialFact, OfficialSource } from "./official/types";

// Each mapping is one concrete opportunity a reviewer can check. Avoid
// inferring a social scene, academic quality, award eligibility or access.
const opportunities = {
  events: ["LIST_SATURDAY", "big_event", "Campus events", /\b(?:homecoming (?:concert|festival|week)|campus-wide festival|campus concerts?)\b/i],
  building: ["LIST_ACTIVITIES", "building", "Robotics or coding", /\b(?:robotics|coding|programming) (?:club|team)\b/i],
  performing: ["LIST_ACTIVITIES", "performing", "Music, theater or dance", /\b(?:marching band|dance company|student orchestra|theat(?:re|er) troupe)\b/i],
  debate: ["LIST_ACTIVITIES", "debate", "Debate or Model UN", /\b(?:debate (?:club|team|society)|model united nations)\b/i],
  media: ["LIST_ACTIVITIES", "media", "Student media", /\bstudent(?:-run)? (?:newspaper|radio station)\b/i],
  outdoor: ["LIST_ACTIVITIES", "outdoor", "Outdoor clubs", /\b(?:outdoors?|hiking|climbing|outing) club\b/i],
  clubSports: ["LIST_ACTIVITIES", "club_sports", "Club or intramural sports", /\b(?:intramural sports|club sports)\b/i],
  esports: ["LIST_ACTIVITIES", "esports", "Esports or gaming", /\b(?:e-?sports|gaming) (?:team|club)\b/i],
  merit: ["LIST_COST", "merit", "Merit scholarships", /\b(?:merit[- ]based|academic merit) (?:award|scholarship)s?\b/i],
} as const;
type Key = keyof typeof opportunities;
type Fact = Pick<OfficialFact, "unitId" | "id" | "field" | "category">;

// Explicit human mappings for curated citations. A generic scholarship page
// or organization name alone gives no points.
const curated = new Map<string, [number, Key]>([
  ["emory-student-programming", [139658, "events"]],
  ["miami-hurricane-productions", [135726, "events"]],
  ["uf-solar-gators", [134130, "building"]],
  ["uf-presidential", [134130, "merit"]],
]);

const categoryFor = (key: Key) => key === "merit" ? "scholarship" : "campus";

// Discovered tags are proposed from exact public quotations only, then
// stored with the claim for approval. Never classify an old approval on read.
export function proposeOpportunity(category: OfficialSource["category"], quote: string) {
  if (category !== "campus" && category !== "scholarship") return null;
  const matches = (Object.keys(opportunities) as Key[]).filter((key) =>
    categoryFor(key) === category && opportunities[key][3].test(quote));
  return matches.length === 1 ? "opportunity-" + matches[0] : null;
}

function opportunity(fact: Fact) {
  const fixed = curated.get(fact.id);
  const key = fixed?.[0] === fact.unitId ? fixed[1] :
    fact.id.startsWith("discover-" + fact.unitId + "-") && fact.field?.startsWith("opportunity-")
      ? fact.field.slice("opportunity-".length) as Key : undefined;
  if (!key || !Object.hasOwn(opportunities, key) || fact.category !== categoryFor(key)) return;
  return opportunities[key];
}

export function opportunityLabel(fact: Fact) {
  return opportunity(fact)?.[2];
}

export function hasMeritOpportunity(unitId: number, facts: readonly OfficialFact[]) {
  return facts.some((fact) => fact.unitId === unitId && opportunity(fact) === opportunities.merit);
}

export function matchingOpportunity(answer: ListAnswer, unitId: number | null | undefined, facts: readonly OfficialFact[]) {
  if (!unitId || answer.unsure || answer.options.includes("flexible")) return;
  for (const fact of facts) {
    if (fact.unitId !== unitId) continue;
    const tag = opportunity(fact);
    if (tag && tag[0] === answer.questionKey && answer.options.includes(tag[1])) return fact;
  }
}
