import type { ListProfile } from "../interview/list-profile";
import type { ListScorableCollege } from "./list-fit";
import type { RecommendationProfile } from "./recommendation";
import { firstProgram, matchPrograms, PROGRAM_YEAR } from "./ipeds-programs";
import type { OfficialFact } from "./official/types";
import snapshot from "./college-research-data.json";

// Like research.ts, this code runs on the server. Only send the relevant
// field title to the UI. Two-digit entries match a full CIP family, while
// four-digit entries match a field. Prefer specific titles when possible.
const fields: Record<string, string> = snapshot.fields;
const bySchool: Record<string, string[]> = snapshot.bySchool;
const fieldGroups = new Map<string, string[]>([
  ["cs", ["1107", "1101", "3008", "3016", "3039", "3048"]],
  ["engineering", ["14"]],
  ["business", ["5201", "5202", "52"]],
  ["biology", ["2601", "5111", "26", "3027"]],
  ["nursing", ["5138", "5139", "5100", "51"]],
  ["psychology", ["4201", "2615", "42", "3010"]],
  ["economics", ["4506", "3049", "3039", "3040", "3051"]],
  ["politics", ["4510", "2200", "3046", "3051"]],
  ["physical_science", ["2701", "4008", "4005", "2703", "4011", "3008"]],
  ["environment", ["0301", "0302", "3041", "3044"]],
  ["humanities", ["2301", "5401", "3801", "23"]],
  ["communications", ["0901", "0904", "0907", "0909", "0999"]],
  ["visual_arts", ["5007", "5004", "5002", "5006", "5011"]],
  ["performing_arts", ["5009", "5005", "5003"]],
  ["education", ["13"]],
]);

function priorField(list: ListProfile, id: number | null | undefined) {
  const answer = list.answers.LIST_FIELDS;
  const codes = id && bySchool[id];
  if (!codes || !answer || answer.unsure) return null;
  for (const option of answer.options) {
    // Never infer a field from a custom answer or treat missing evidence as
    // a mismatch. One historical signal regardless of how many fields match.
    for (const group of fieldGroups.get(option) ?? []) {
      const code = codes.find((value) => value.startsWith(group));
      if (code && fields[code]) return { field: fields[code], program: firstProgram(id, [code]) };
    }
  }
  return null;
}

// Score proximity supplies context only. Use a single contribution
// smaller than an ordinary interview preference (8). Never add SAT and ACT.
function testSignal(profile: RecommendationProfile | null, college: ListScorableCollege) {
  const tests = [
    { name: "SAT", score: profile?.sat_score, average: college.sat_avg, bands: [50, 100, 150] },
    { name: "ACT", score: profile?.act_score, average: college.act_avg, bands: [1, 3, 5] },
  ];
  let best: { weight: number; reason: string } | null = null;
  for (const { name, score, average, bands } of tests) {
    if (!score || !average || score < 0 || average < 0) continue;
    const index = bands.findIndex((limit) => Math.abs(score - average) <= limit);
    if (index < 0) continue;
    const weight = 6 - 2 * index;
    if (best && best.weight >= weight) continue;
    const limit = bands[index];
    best = { weight, reason: `The college’s ${name} average is within ${limit} ${limit === 1 ? "point" : "points"} of the score on file.` };
  }
  return best;
}

/** V3-only signals outside the per-answer comparisons. An answered interview
 * question replaces the corresponding manual preference. Reputation is
 * handled exclusively by LIST_PRIORITIES in the interview scoring loop. */
export function listSignals(
  profile: RecommendationProfile | null,
  college: ListScorableCollege,
  list: ListProfile,
  academicPriority: number,
  facts: readonly OfficialFact[],
) {
  let score = 0;
  const factors: string[] = [];
  const programs = matchPrograms(list.answers.LIST_FIELDS, college.scorecard_id, facts);
  // A confirmed program earns its interview weight in list-fit. Only use
  // a historical lead if no selected field has direct program evidence.
  const prior = programs.count ? null : priorField(list, college.scorecard_id);
  const fieldEvidence = programs.reported[0] ?? programs.official[0] ?? prior?.program ?? prior?.field ?? null;
  if (prior) {
    // A single historical lead must never outweigh one confirmed choice.
    score += Math.round(4 * academicPriority / programs.unresolved.length);
    factors.push(prior.program
      ? `Related bachelor’s program · ${prior.program} (IPEDS ${PROGRAM_YEAR}).`
      : `Past bachelor’s degrees include ${prior.field}.`);
  }
  const state = college.state_region?.trim().toUpperCase();
  if (!list.answers.LIST_REGIONS && state && profile?.geographic_preferences?.some((s) => s.trim().toUpperCase() === state)) {
    score += 15;
    factors.push(`${state} is a preferred state on the profile.`);
  }
  const type = profile?.target_school_type?.trim().toLowerCase();
  if (!list.answers.LIST_TYPE && (type === "public" || type === "private") && college.institution_type?.toLowerCase().startsWith(type)) {
    score += 10;
    factors.push(`This ${type} college matches the school type selected in the profile.`);
  }
  const net = college.net_price_avg;
  if (!list.answers.LIST_COST && profile?.financial_aid_needed && net != null && net < 30000) {
    score += net < 20000 ? 10 : 5;
    factors.push(`Financial aid is a priority in the profile. Average annual net price is $${net.toLocaleString("en-US")}.`);
  }
  if (college.graduation_rate != null && college.graduation_rate > 0.8 && college.graduation_rate <= 1) {
    score += 5;
    factors.push(`The college reports a ${Math.round(college.graduation_rate * 100)}% graduation rate.`);
  }
  const test = testSignal(profile, college);
  if (test) {
    score += test.weight;
    factors.push(test.reason);
  }
  return { score, factors, fieldEvidence, programs };
}
