import { questionFor } from "../interview/template";
import type { ListAnswer, ListProfile } from "../interview/list-profile";
import type { RecommendationProfile, ScorableCollege } from "./recommendation";
import { campusSetting, settingLabel, settingVerdict } from "./ipeds-locale";
import type { OfficialFact } from "./official/types";
import { PROGRAM_YEAR } from "./ipeds-programs";
import { aidEvidence, cdsFor, classEvidence } from "./cds";
import { listSignals } from "./list-signals";

/**
 * Rule-based college-list fit for the v3 stage 1 interview. Every effect is
 * explainable and linked to the answer behind it:
 * - match / mismatch: a known catalog value agrees or disagrees (± points);
 * - verify: the catalog has no data yet, so the counselor checks it per school;
 * - unknown: the college is missing that value; flexible: no preference.
 * Unknown or unverified data never penalizes a school. A deal-breaker excludes a
 * school only on a known mismatch, and every exclusion carries its reason.
 * No AI and no inference from free text.
 */
export type ListFitStatus = "match" | "mismatch" | "verify" | "unknown" | "flexible";
export type ListFitComparison = {
  questionKey: string;
  answerId: string;
  revision: number;
  version: number;
  criterion: string;
  importance: ListAnswer["importance"];
  status: ListFitStatus;
  points: number;
  reason: string;
};
export interface ListScorableCollege extends ScorableCollege {
  id: string;
  scorecard_id?: number | null;
  name?: string | null;
  acceptance_rate?: number | null;
  earnings_median_10yr?: number | null;
}
export type ListFitResult = {
  score: number;
  factors: string[];
  fieldEvidence: string | null;
  fitComparisons: ListFitComparison[];
  requirementMismatches: number;
  unverifiedRequirements: string[];
  excludedReasons: string[];
  namedByStudent: boolean;
};

export const REGION_OF_STATE: Record<string, string> = {
  ME: "new_england", NH: "new_england", VT: "new_england", MA: "new_england", RI: "new_england", CT: "new_england",
  NY: "mid_atlantic", NJ: "mid_atlantic", PA: "mid_atlantic", DE: "mid_atlantic", MD: "mid_atlantic", DC: "mid_atlantic",
  VA: "south", WV: "south", NC: "south", SC: "south", GA: "south", FL: "south", AL: "south", MS: "south", TN: "south",
  KY: "south", AR: "south", LA: "south",
  OH: "midwest", MI: "midwest", IN: "midwest", IL: "midwest", WI: "midwest", MN: "midwest", IA: "midwest", MO: "midwest",
  ND: "midwest", SD: "midwest", NE: "midwest", KS: "midwest",
  TX: "southwest", OK: "southwest", NM: "southwest", AZ: "southwest",
  CO: "mountain", UT: "mountain", NV: "mountain", ID: "mountain", MT: "mountain", WY: "mountain",
  CA: "west_coast", OR: "west_coast", WA: "west_coast", AK: "west_coast", HI: "west_coast",
};
/** A deliberately coarse, state-level climate grouping. Shown as approximate. */
export const CLIMATE_OF_STATE: Record<string, string> = {
  FL: "warm", HI: "warm", AZ: "warm", TX: "warm", LA: "warm", MS: "warm", AL: "warm", GA: "warm", SC: "warm", NV: "warm", NM: "warm",
  ME: "four_seasons", NH: "four_seasons", VT: "four_seasons", MA: "four_seasons", RI: "four_seasons", CT: "four_seasons",
  NY: "four_seasons", PA: "four_seasons", OH: "four_seasons", MI: "four_seasons", IN: "four_seasons", IL: "four_seasons",
  WI: "four_seasons", MN: "four_seasons", IA: "four_seasons", ND: "four_seasons", SD: "four_seasons", NE: "four_seasons",
  CO: "four_seasons", UT: "four_seasons", ID: "four_seasons", MT: "four_seasons", WY: "four_seasons", AK: "four_seasons",
  CA: "mild", OR: "mild", WA: "mild", NC: "mild", VA: "mild", TN: "mild", KY: "mild", MD: "mild", DE: "mild", DC: "mild",
  NJ: "mild", WV: "mild", AR: "mild", OK: "mild", MO: "mild", KS: "mild",
};
const AREA_OF_CRITERION: Record<string, string> = {
  program: "academics", direct_admit: "academics", classes: "academics", intensity: "academics",
  social: "social", greek: "social", housing: "social", student_body: "social",
  setting: "location", regions: "location", regions_avoid: "location", weather: "location", distance: "location",
  size: "size", cost: "cost", type: "cost", sports: "sports", support: "support", programs: "academics",
};
// A mailing address may contain either the full state name or its postal code.
// Never guess the state by taking the first two characters (e.g. Maine -> MA).
const STATE_ABBREVIATIONS: Record<string, string> = {
  "PUERTO RICO": "PR", "GUAM": "GU", "AMERICAN SAMOA": "AS",
  "NORTHERN MARIANA ISLANDS": "MP", "U.S. VIRGIN ISLANDS": "VI",
  "ALABAMA": "AL", "ALASKA": "AK", "ARIZONA": "AZ", "ARKANSAS": "AR",
  "CALIFORNIA": "CA", "COLORADO": "CO", "CONNECTICUT": "CT", "DELAWARE": "DE",
  "DISTRICT OF COLUMBIA": "DC", "FLORIDA": "FL", "GEORGIA": "GA", "HAWAII": "HI",
  "IDAHO": "ID", "ILLINOIS": "IL", "INDIANA": "IN", "IOWA": "IA",
  "KANSAS": "KS", "KENTUCKY": "KY", "LOUISIANA": "LA", "MAINE": "ME",
  "MARYLAND": "MD", "MASSACHUSETTS": "MA", "MICHIGAN": "MI", "MINNESOTA": "MN",
  "MISSISSIPPI": "MS", "MISSOURI": "MO", "MONTANA": "MT", "NEBRASKA": "NE",
  "NEVADA": "NV", "NEW HAMPSHIRE": "NH", "NEW JERSEY": "NJ", "NEW MEXICO": "NM",
  "NEW YORK": "NY", "NORTH CAROLINA": "NC", "NORTH DAKOTA": "ND", "OHIO": "OH",
  "OKLAHOMA": "OK", "OREGON": "OR", "PENNSYLVANIA": "PA", "RHODE ISLAND": "RI",
  "SOUTH CAROLINA": "SC", "SOUTH DAKOTA": "SD", "TENNESSEE": "TN", "TEXAS": "TX",
  "UTAH": "UT", "VERMONT": "VT", "VIRGINIA": "VA", "WASHINGTON": "WA",
  "WEST VIRGINIA": "WV", "WISCONSIN": "WI", "WYOMING": "WY",
};

export function stateCode(value: string | null | undefined) {
  const key = value?.trim().toUpperCase();
  if (!key) return null;
  return Object.hasOwn(REGION_OF_STATE, key) || ["AS", "GU", "MP", "PR", "VI"].includes(key)
    ? key : STATE_ABBREVIATIONS[key] ?? null;
}

const BASE_WEIGHT = { preference: 8, important: 14, requirement: 20 } as const;
const PRIORITY_FACTORS = [1.5, 1.25, 1.1];

export function priorityFactor(priorities: string[], area: string) {
  const i = priorities.indexOf(area);
  return i >= 0 && i < PRIORITY_FACTORS.length ? PRIORITY_FACTORS[i] : 1;
}
function labels(key: string, ids: string[]) {
  const q = questionFor(key, "student");
  return ids.map((id) => q?.options?.find((o) => o.id === id)?.label ?? id).join("; ");
}
function sizeBand(size: number) {
  return size < 2000 ? "xs" : size < 5000 ? "small" : size < 15000 ? "medium" : size < 30000 ? "large" : "xl";
}
const usd = (v: number) => `$${v.toLocaleString("en-US")}`;
type Verdict = { status: ListFitStatus; reason: string } | null;

function evaluate(a: ListAnswer, c: ListScorableCollege, homeState: string | null): Verdict {
  const picks = a.options;
  const state = stateCode(c.state_region);
  const name = c.name ?? "this college";
  if (!picks.length || picks.includes("flexible")) return { status: "flexible", reason: "No preference; no ranking effect." };
  switch (a.questionKey) {
    case "LIST_SIZE": {
      if (!c.undergraduate_size) return { status: "unknown", reason: "Enrollment is not in the catalog." };
      const band = sizeBand(c.undergraduate_size);
      return { status: picks.includes(band) ? "match" : "mismatch", reason: `${c.undergraduate_size.toLocaleString("en-US")} undergraduates (${labels(a.questionKey, [band])}).` };
    }
    case "LIST_SETTING":
      return settingVerdict(c, picks);
    case "LIST_REGIONS": {
      if (!state || !REGION_OF_STATE[state]) return { status: "unknown", reason: "The catalog can’t confirm a match to your preferred regions." };
      return { status: picks.includes(REGION_OF_STATE[state]) ? "match" : "mismatch", reason: `In ${state} (${labels(a.questionKey, [REGION_OF_STATE[state]])}).` };
    }
    case "LIST_REGIONS_AVOID": {
      if (!state || !REGION_OF_STATE[state]) return { status: "unknown", reason: "Check whether the campus is in a region to avoid. Its region is unknown." };
      return picks.includes(REGION_OF_STATE[state])
        ? { status: "mismatch", reason: `In ${state}, a region the student would rather avoid.` }
        : null;
    }
    case "LIST_WEATHER": {
      if (a.importance === "requirement") return { status: "verify", reason: "Check the campus climate. The catalog only estimates weather by state." };
      const climate = state ? CLIMATE_OF_STATE[state] : undefined;
      if (!climate) return { status: "unknown", reason: "The college's state is not in the catalog." };
      return { status: picks.includes(climate) ? "match" : "mismatch", reason: `${state}: ${labels(a.questionKey, [climate]).toLowerCase()} (approximate, by state).` };
    }
    case "LIST_DISTANCE":
      if (picks.includes("us") || picks.includes("world")) return { status: "flexible", reason: "Open to anywhere; no ranking effect." };
      return { status: "verify", reason: `Check travel time from home (${labels(a.questionKey, picks).toLowerCase()}). The catalog does not include travel times.` };
    case "LIST_TYPE": {
      const ownership = c.institution_type?.trim();
      const type = ownership && ["Public", "Private nonprofit", "Private for-profit"].includes(ownership)
        ? ownership : null;
      if (picks.includes("in_state")) {
        const home = stateCode(homeState);
        if (type && type !== "Public") return { status: "mismatch", reason: `${type}, outside the in-state public preference.` };
        if (home && state && state !== home) return { status: "mismatch", reason: `In ${state}, outside the home state of ${home}.` };
        if (!home) return { status: "unknown", reason: "Confirm your home state to check in-state status." };
        if (!state) return { status: "unknown", reason: "The college's state is missing. Check in-state status." };
        if (!type) return { status: "unknown", reason: "Check whether this in-state college is public." };
        return { status: "match", reason: `In-state public university (${state}).` };
      }
      if (!type) return { status: "unknown", reason: "Public or private is not in the catalog." };
      const value = type === "Public" ? "public" : type === "Private nonprofit" ? "private" : "for_profit";
      return { status: picks.includes(value) ? "match" : "mismatch", reason: `${type}.` };
    }
    case "LIST_INTENSITY":
      // Admissions selectivity cannot establish the workload students experience.
      return { status: "verify", reason: `Check the academic workload at ${name}.` };
    case "LIST_COST": {
      const pick = picks[0];
      const net = c.net_price_avg ?? null;
      if (pick === "no_limit") return { status: "flexible", reason: "Cost won't limit choices; no ranking effect." };
      if (pick === "ask_parents") return { status: "unknown", reason: "Waiting on the family's view of cost." };
      const aid = cdsFor(c.scorecard_id)?.aid;
      const evidence = aid && aidEvidence(aid, pick, a.importance === "requirement", net);
      if (evidence) return evidence;
      if (pick === "merit") return { status: "verify", reason: `Check merit scholarships at ${name}.` };
      if (a.importance === "requirement" && pick === "need_aid")
        return { status: "verify", reason: "Check the college’s net price calculator for your family’s likely cost." };
      if (net == null) return { status: "unknown", reason: "Average net price is not in the catalog." };
      if (pick === "compare") return { status: "flexible", reason: `Average net price ${usd(net)}, shown for comparison.` };
      return net < 20000
        ? { status: "match", reason: `Average net price ${usd(net)}. This is an average, not a personal aid offer.` }
        : net < 30000
          ? { status: "flexible", reason: `Average net price ${usd(net)}: moderate. Check the net price calculator.` }
          : { status: "mismatch", reason: `Average net price ${usd(net)}. Check the net price calculator; aid varies by family.` };
    }
    case "LIST_FIELDS": {
      const fields = labels(a.questionKey, picks.filter((p) => p !== "other"));
      const other = picks.includes("other") ? a.text.trim() : "";
      const choices = [fields, other].filter(Boolean).join(", ") || "your chosen field";
      return { status: "verify", reason: `Check that ${name} offers ${choices}.` };
    }
    case "LIST_DIRECT_ADMIT":
      if (picks.includes("later")) return { status: "flexible", reason: "Fine applying to the major later; no ranking effect." };
      if (picks.includes("explain")) return { status: "unknown", reason: "Explain direct admission at the next meeting." };
      return { status: "verify", reason: `Check whether ${name} admits freshmen directly into the major.` };
    case "LIST_CLASSES": {
      if (picks[0] === "lecture") return { status: "flexible", reason: "Comfortable with large lectures." };
      const classes = cdsFor(c.scorecard_id)?.classes;
      const evidence = classes && classEvidence(classes, picks[0], a.importance === "requirement");
      return evidence ?? { status: "verify", reason: `Check class sizes at ${name} (${labels(a.questionKey, picks).toLowerCase()}).` };
    }
    case "LIST_SATURDAY": {
      const locale = campusSetting(c);
      if (a.importance === "requirement") return { status: "verify", reason: `Check weekend life at ${name} (${labels(a.questionKey, picks).toLowerCase()}).` };
      const city = picks.includes("city"), outdoors = picks.includes("outdoors");
      const cityFit = locale === "city", outdoorsFit = locale === "rural" || locale === "town";
      if ((city && cityFit) || (outdoors && outdoorsFit))
        return { status: "match", reason: city && cityFit ? `${settingLabel(c)} campus.` : `${settingLabel(c)}, closer to the outdoors.` };
      const open = picks.filter((p) => !["city", "outdoors", "friends", "activity"].includes(p));
      if (open.length)
        return { status: "verify", reason: `Check the social scene at ${name}: ${labels(a.questionKey, open).toLowerCase()}.` };
      if ((city || outdoors) && locale) return { status: "mismatch", reason: `${settingLabel(c)} campus.` };
      return { status: "flexible", reason: "These fit most campuses; no ranking effect." };
    }
    case "LIST_GREEK":
      return { status: "verify", reason: `Check the share of students in fraternities and sororities at ${name}.` };
    case "LIST_SPORTS":
      if (a.importance === "requirement" && (picks.includes("some") || picks.includes("club")))
        return { status: "verify", reason: `Check sports at ${name} (${labels(a.questionKey, picks).toLowerCase()}).` };
      if (picks.includes("some") || picks.includes("club")) return { status: "flexible", reason: "Most campuses fit; no ranking effect." };
      return { status: "verify", reason: picks.includes("varsity") ? `Check the team and division at ${name}.` : `Check whether ${name} has big-time football and game-day culture.` };
    case "LIST_HOUSING":
      return { status: "verify", reason: `Check housing at ${name}: ${labels(a.questionKey, picks).toLowerCase()}.` };
    case "LIST_STUDENT_BODY":
      return { status: "verify", reason: `Check the student body at ${name}: ${labels(a.questionKey, picks).toLowerCase()}${a.text ? ` (${a.text})` : ""}.` };
    case "LIST_SUPPORT":
    case "LIST_PROGRAMS":
      return { status: "verify", reason: `Check at ${name}: ${labels(a.questionKey, picks)}.` };
    default:
      return null;
  }
}

/** Scores one college against a student's v3 list profile. Pure; unit-tested. */
export function scoreCollegeWithListProfile(
  profile: RecommendationProfile | null,
  college: ListScorableCollege,
  list: ListProfile,
  homeState: string | null,
  facts: readonly OfficialFact[] = [],
): ListFitResult {
  const base = listSignals(profile, college, list, priorityFactor(list.priorities, "academics"), facts);
  let score = base.score, requirementMismatches = 0;
  const comparisons: ListFitComparison[] = [], excludedReasons: string[] = [];
  for (const a of Object.values(list.answers)) {
    if (a.unsure) continue;
    // Written deal-breakers have no structured criterion and are reviewed once for the list.
    if (!a.criterion && a.questionKey !== "LIST_ACTIVITIES") continue;
    // A reported major is enough for discovery. Keep the interview answer
    // for later research without giving points or implying guaranteed entry.
    if (a.questionKey === "LIST_DIRECT_ADMIT" && a.options.includes("direct") && base.programs.count) {
      const fields = questionFor(a.questionKey, "student")?.branch?.options ?? [];
      if (list.answers.LIST_FIELDS.options.some((id) => fields.includes(id) && !base.programs.unresolved.includes(id))) continue;
    }
    const criterion = a.criterion ?? "activities";
    const factor = priorityFactor(list.priorities, AREA_OF_CRITERION[criterion] ?? "");
    const weight = Math.round(BASE_WEIGHT[a.importance] * factor);
    const source = {
      questionKey: a.questionKey, answerId: a.answerId, revision: a.revision, version: a.version,
      criterion, importance: a.importance,
    };
    // One question can have up to three choices. Score it at most once and
    // keep checks for the remaining fields separate from the positive evidence.
    if (a.questionKey === "LIST_FIELDS" && base.programs.count) {
      const { reported, official, unresolved, count } = base.programs;
      const descriptions = [];
      if (reported.length) descriptions.push(`${reported.join(" · ")} (IPEDS ${PROGRAM_YEAR})`);
      if (official.length) descriptions.push(`${official.join(" · ")} (university website)`);
      const points = Math.round(weight * count / a.options.length);
      score += points;
      comparisons.push({
        ...source, status: "match", points,
        reason: `Bachelor’s ${count === 1 ? "program" : "programs"} · ${descriptions.join(" · ")}.`,
      });
      if (unresolved.length) {
        const check = evaluate({ ...a, options: unresolved }, college, homeState);
        if (check) comparisons.push({ ...source, ...check, points: 0 });
      }
      continue;
    }
    const verdict =
      a.questionKey === "LIST_ACTIVITIES"
        ? a.options.length && !a.options.includes("flexible")
          ? { status: "verify" as const, reason: `Check activities at ${college.name ?? "this college"}: ${labels(a.questionKey, a.options).toLowerCase()}.` }
          : null
        : evaluate(a, college, homeState);
    if (!verdict) continue;
    // Avoided regions only ever subtract; nothing is earned for being elsewhere.
    const points = verdict.status === "match" ? weight : verdict.status === "mismatch" ? -weight : 0;
    score += points;
    if (verdict.status === "mismatch" && a.importance === "requirement") {
      requirementMismatches++;
      excludedReasons.push(verdict.reason);
    }
    comparisons.push({ ...source, ...verdict, points });
  }
  // Priorities that read catalog outcome data directly.
  const rankAnswer = list.answers.LIST_PRIORITIES;
  const rank = college.usnews_national_rank ?? college.usnews_liberal_arts_rank ?? null;
  const reputation = priorityFactor(list.priorities, "reputation");
  if (rankAnswer && reputation > 1 && rank != null && rank > 0 && rank <= 100) {
    const category = college.usnews_national_rank != null ? "National Universities" : "National Liberal Arts Colleges";
    const bonus = Math.round((rank <= 25 ? 10 : rank <= 50 ? 7 : 4) * (reputation - 1) * 2);
    score += bonus;
    comparisons.push({ questionKey: "LIST_PRIORITIES", answerId: rankAnswer.answerId, revision: rankAnswer.revision, version: rankAnswer.version, criterion: "reputation", importance: "preference", status: "match", points: bonus, reason: `Reputation is a top priority. U.S. News ranks this school #${rank} for ${category}.` });
  }
  const career = priorityFactor(list.priorities, "career");
  const earnings = college.earnings_median_10yr ?? null;
  if (rankAnswer && career > 1 && earnings) {
    const bonus = earnings >= 75000 ? Math.round(8 * career) : earnings >= 60000 ? Math.round(4 * career) : 0;
    if (bonus) {
      score += bonus;
      comparisons.push({ questionKey: "LIST_PRIORITIES", answerId: rankAnswer.answerId, revision: rankAnswer.revision, version: rankAnswer.version, criterion: "career", importance: "preference", status: "match", points: bonus, reason: `Career outcomes are a top priority. Median earnings are ${usd(earnings)} ten years after entry.` });
    }
  }
  if (list.ruledOutCollegeIds.includes(college.id)) excludedReasons.unshift("The student ruled this college out.");
  return {
    score,
    factors: base.factors,
    fieldEvidence: base.fieldEvidence,
    fitComparisons: comparisons,
    requirementMismatches,
    unverifiedRequirements: comparisons
      .filter((c) => c.importance === "requirement" && (c.status === "unknown" || c.status === "verify"))
      .map((c) => c.reason),
    excludedReasons,
    namedByStudent: list.likedCollegeIds.includes(college.id),
  };
}


/** Keep named schools in their correct group. Unverified requirements never
 * count as a match, a negative score, or a reason to hide a search result. */
export function selectRecommendations<T extends Pick<ListFitResult, "excludedReasons" | "namedByStudent" | "score" | "unverifiedRequirements">>(
  candidates: readonly T[], limit: number,
) {
  const eligible = candidates.filter((c) => !c.excludedReasons.length).sort((a, b) =>
    a.unverifiedRequirements.length - b.unverifiedRequirements.length ||
    Number(b.namedByStudent) - Number(a.namedByStudent) ||
    b.score - a.score
  );
  let count = 0;
  return eligible.filter((c) => c.namedByStudent || ++count <= limit);
}
