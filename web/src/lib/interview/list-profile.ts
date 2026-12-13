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
  return {
    answers: result,
    priorities: result.LIST_PRIORITIES?.options ?? [],
    likedCollegeIds: result.LIST_COLLEGES_LIKED?.options ?? [],
    ruledOutCollegeIds: result.LIST_COLLEGES_RULED_OUT?.options ?? [],
    hasAny: Object.keys(result).length > 0,
  };
}

/** How each stage 1 answer is used, shown to counselors beside the answer. */
export const LIST_USES: Record<string, string> = {
  LIST_MAJOR_STATUS: "Decides whether field and major checks apply",
  LIST_FIELDS: "Checked at each college until program data is in the catalog",
  LIST_DIRECT_ADMIT: "Checked at each college",
  LIST_CLASSES: "Checked at each college",
  LIST_INTENSITY: "Scored against admit rate",
  LIST_SIZE: "Scored against enrollment",
  LIST_SETTING: "Scored against campus setting; college towns are checked",
  LIST_DISTANCE: "Checked at each college until campus locations are in the catalog",
  LIST_REGIONS: "Scored against the college's state",
  LIST_REGIONS_AVOID: "Subtracts points; a deal-breaker removes colleges",
  LIST_WEATHER: "Scored by state (approximate)",
  LIST_SATURDAY: "City and outdoors are scored; the rest is checked",
  LIST_GREEK: "Checked at each college",
  LIST_SPORTS: "Checked at each college",
  LIST_VARSITY_DETAIL: "Detail for the athletics check",
  LIST_HOUSING: "Checked at each college",
  LIST_STUDENT_BODY: "Checked at each college",
  LIST_IDENTITY_DETAIL: "Detail for the student body check",
  LIST_ACTIVITIES: "Checked at each college",
  LIST_COST: "Scored against average net price",
  LIST_TYPE: "Scored against public or private and home state",
  LIST_SUPPORT: "Checked at each college",
  LIST_PROGRAMS: "Checked at each college",
  LIST_COLLEGES_LIKED: "Always shown in recommendations",
  LIST_COLLEGES_RULED_OUT: "Removed from recommendations",
  LIST_PRIORITIES: "Weights the matching questions",
  LIST_DEALBREAKERS: "For the counselor to turn into checks or exclusions",
};
/** Where a parent's college-list answer and the student's differ. */
export function parentListConflicts(answers: Pick<InterviewAnswer, "respondent_kind" | "respondent_user_id" | "question_key" | "state" | "structured_response" | "answer" | "template_version">[]) {
  const pairs = [["R9", "LIST_COST", "Cost"], ["R10", "LIST_DISTANCE", "Distance from home"]] as const;
  const student = answers.find((a) => a.respondent_kind === "student");
  if (!student) return [];
  return pairs.flatMap(([parentKey, studentKey, topic]) => {
    const own = answers.find((a) => a.respondent_kind === "student" && a.question_key === studentKey && a.state === "answered");
    return answers
      .filter((a) => a.respondent_kind === "parent" && a.question_key === parentKey && a.state === "answered")
      .filter((p) => own && p.structured_response?.optionIds[0] !== own.structured_response?.optionIds[0])
      .map((p) => ({ topic, parentUserId: p.respondent_user_id, parentAnswer: p.answer, studentAnswer: own!.answer }));
  });
}
