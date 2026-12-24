import { responseIsActive } from "./conversation";
import { questionFor, type InterviewAnswer } from "./template";

/**
 * The stage 1 (v3) college-list answers of one student, read from their
 * current, active responses. Only the student's own direct choices count:
 * parent answers, outdated wordings, inactive follow-ups and deferred or
 * declined answers never become preferences, and nothing is inferred from text.
 */
export type ListAnswer = {
  questionKey: string;
  answerId: string;
  revision: number;
  version: number;
  criterion: string | null;
  options: string[];
  text: string;
  importance: "preference" | "important" | "requirement";
  unsure: boolean;
};
export type ListProfile = {
  answers: Record<string, ListAnswer>;
  /** LIST_PRIORITIES option ids, most important first. */
  priorities: string[];
  likedCollegeIds: string[];
  ruledOutCollegeIds: string[];
  hasWrittenDealbreakers: boolean;
  hasAny: boolean;
};

export function listProfile(answers: InterviewAnswer[]): ListProfile {
  const own = answers.filter((a) => a.respondent_kind === "student");
  const result: Record<string, ListAnswer> = {};
  for (const a of own) {
    if (!a.question_key.startsWith("LIST_")) continue;
    const q = questionFor(a.question_key, "student");
    const s = a.structured_response;
    if (
      !q ||
      !s ||
      a.template_version !== q.version ||
      !["answered", "unsure"].includes(a.state) ||
      !responseIsActive(a, own)
    )
      continue;
    result[a.question_key] = {
      questionKey: a.question_key,
      answerId: a.id,
      revision: a.revision,
      version: a.template_version ?? 3,
      criterion: q.criterion ?? null,
      options: a.state === "unsure" ? [] : s.optionIds,
      text: s.text,
      importance: s.importance,
      unsure: a.state === "unsure",
    };
  }
  const note = result.LIST_DEALBREAKERS;
  return {
    answers: result,
    priorities: result.LIST_PRIORITIES?.options ?? [],
    likedCollegeIds: result.LIST_COLLEGES_LIKED?.options ?? [],
    ruledOutCollegeIds: result.LIST_COLLEGES_RULED_OUT?.options ?? [],
    hasWrittenDealbreakers: Boolean(note && !note.unsure && note.text.trim()),
    hasAny: Object.keys(result).length > 0,
  };
}

/** How each stage 1 answer is used, shown to counselors beside the answer. */
export const LIST_USES: Record<string, string> = {
  LIST_MAJOR_STATUS: "Decides whether field and major checks apply",
  LIST_FIELDS: "Scored against reported bachelor’s programs. Check any unresolved fields.",
  LIST_DIRECT_ADMIT: "Saved for application research. Entry policies have no effect on Explore.",
  LIST_CLASSES: "Reported section sizes guide the match. Check teaching style and faculty access.",
  LIST_INTENSITY: "Check academic workload with each college",
  LIST_SIZE: "Scored against enrollment",
  LIST_SETTING: "Scored against campus setting and city size. Check college-town life separately.",
  LIST_DISTANCE: "Check travel time from home for each college",
  LIST_REGIONS: "Scored against the college's state",
  LIST_REGIONS_AVOID: "Subtracts points. A deal-breaker removes colleges.",
  LIST_WEATHER: "Estimated by state. Check required weather separately.",
  LIST_SATURDAY: "A documented campus event can support a preference for big events. Check the social atmosphere separately.",
  LIST_GREEK: "Checked at each college",
  LIST_SPORTS: "Checked at each college",
  LIST_VARSITY_DETAIL: "Detail for the athletics check",
  LIST_HOUSING: "Checked at each college",
  LIST_STUDENT_BODY: "Checked at each college",
  LIST_IDENTITY_DETAIL: "Detail for the student body check",
  LIST_ACTIVITIES: "Documented activities can support an interest. Check participation and availability.",
  LIST_COST: "Compare reported aid and relevant net prices. Check eligibility and personal cost.",
  LIST_TYPE: "Checks institution type and in-state status separately from cost.",
  LIST_SUPPORT: "Checked at each college",
  LIST_PROGRAMS: "Checked at each college",
  LIST_COLLEGES_LIKED: "Prioritized unless excluded or already on the list",
  LIST_COLLEGES_RULED_OUT: "Removed from recommendations",
  LIST_PRIORITIES: "Gives extra weight to the strongest evidence in each priority. Reputation guides research only.",
  LIST_DEALBREAKERS: "For the counselor to turn into checks or exclusions",
};
type ComparedAnswer = Pick<InterviewAnswer, "respondent_kind" | "respondent_user_id" | "question_key" | "state" | "structured_response" | "answer" | "template_version">;
/** Parent questions that mirror a student question, and how the two are compared:
 * "choice" compares the single pick, "set" the picked options in any order, and
 * "extra" flags only what the parent picked beyond the student's own picks. */
export const PARENT_STUDENT_PAIRS = [
  ["R1", "LIST_PRIORITIES", "Top priorities", "set"],
  ["R9", "LIST_COST", "Cost", "choice"],
  ["R10", "LIST_DISTANCE", "Distance from home", "choice"],
  ["R12", "LIST_SUPPORT", "Support at college", "set"],
  ["R7", "J7", "Parents reading essays", "choice"],
  ["R13", "J8", "Who makes the final decision", "choice"],
  ["R14", "J5", "Off-limits essay topics", "extra"],
] as const;
function picked(a: ComparedAnswer, kind: "student" | "parent") {
  const q = questionFor(a.question_key, kind);
  // Only a current-wording choice counts; nothing is inferred from older text.
  if (!q || a.state !== "answered" || !a.structured_response || (a.template_version ?? 1) !== (q.version ?? 1)) return null;
  const ids = a.structured_response.optionIds;
  return { ids, labels: ids.map((id) => q.options?.find((o) => o.id === id)?.label ?? id).join("; ") };
}
/** Where a parent's answer and the student's answer to the same question differ. */
export function parentListConflicts(answers: ComparedAnswer[]) {
  return PARENT_STUDENT_PAIRS.flatMap(([parentKey, studentKey, topic, mode]) => {
    const ownRow = answers.find((a) => a.respondent_kind === "student" && a.question_key === studentKey);
    const own = ownRow && picked(ownRow, "student");
    if (!own) return [];
    return answers
      .filter((a) => a.respondent_kind === "parent" && a.question_key === parentKey)
      .flatMap((row) => {
        const parent = picked(row, "parent");
        if (!parent) return [];
        const differs =
          mode === "choice" ? parent.ids[0] !== own.ids[0]
          : mode === "set" ? [...parent.ids].sort().join() !== [...own.ids].sort().join()
          : parent.ids.some((id) => id !== "flexible" && !own.ids.includes(id));
        return differs ? [{ topic, parentUserId: row.respondent_user_id, parentAnswer: parent.labels, studentAnswer: own.labels }] : [];
      });
  });
}
