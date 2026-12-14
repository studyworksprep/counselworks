import { questionFor, type InterviewAnswer } from "./template";

/** The interview questions where a student (J5) or a parent (R14) marks essay
 * topics as off limits. Stage 3 of each interview writes them; the essay
 * planning board and essay AI assistance read them. */
export const BOUNDARY_KEYS = { student: "J5", parent: "R14" } as const;
export const BOUNDARY_QUESTION_KEYS: string[] = Object.values(BOUNDARY_KEYS);
export type EssayBoundary = {
  source: "student" | "parent";
  /** True when the viewer wrote this answer. */
  own: boolean;
  topics: string[];
  note: string;
};
type BoundaryAnswer = Pick<
  InterviewAnswer,
  "respondent_user_id" | "respondent_kind" | "question_key" | "template_version" | "structured_response" | "state"
>;

/** Off-limits essay topics from current-wording, answered responses. "Nothing
 * is off limits" and unanswered or undecided responses yield no boundary;
 * nothing is inferred from older free-text answers. */
export function essayBoundaries(answers: BoundaryAnswer[], viewerId: string): EssayBoundary[] {
  return answers.flatMap((a) => {
    if (a.question_key !== BOUNDARY_KEYS[a.respondent_kind] || a.state !== "answered" || !a.structured_response) return [];
    const q = questionFor(a.question_key, a.respondent_kind);
    if (!q || (a.template_version ?? 1) !== (q.version ?? 1)) return [];
    const ids = a.structured_response.optionIds.filter((id) => id !== "flexible");
    if (!ids.length) return [];
    const note = a.structured_response.text.trim();
    return [{
      source: a.respondent_kind,
      own: a.respondent_user_id === viewerId,
      // "other" is "a specific event or person (name it below)": the note names it.
      topics: ids.filter((id) => id !== "other" || !note).map((id) => q.options?.find((o) => o.id === id)?.label ?? id),
      note,
    }];
  });
}
/** Plain topic lines for AI guidance: labels plus any named event or person. */
export function boundaryTopics(boundaries: EssayBoundary[]) {
  return [...new Set(boundaries.flatMap((b) => [...b.topics, ...(b.note ? [b.note] : [])]))];
}
