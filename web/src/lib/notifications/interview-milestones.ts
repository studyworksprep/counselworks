import type { SupabaseClient } from "@supabase/supabase-js";
import { STUDENT_QUESTIONS, type InterviewAnswer } from "../interview/template";

/**
 * Stage 1 of the student interview builds the college list. Finishing it is a
 * milestone: the student's checkpoint unlocks Explore colleges
 * (/student-explore) and the counseling team is told once, in the bell.
 */
export const LIST_STAGE = 1;

export const LIST_STAGE_KEYS = new Set(
  STUDENT_QUESTIONS.filter((q) => q.stage === LIST_STAGE).map((q) => q.key),
);

/**
 * A stage-1 finish needs at least one current stage-1 answer that says
 * something (answered or still exploring). Every question stays optional.
 */
export function hasListStageAnswer(
  answers: Pick<InterviewAnswer, "question_key" | "template_version" | "state">[],
): boolean {
  const version = new Map(STUDENT_QUESTIONS.map((q) => [q.key, q.version ?? 2]));
  return answers.some(
    (a) =>
      LIST_STAGE_KEYS.has(a.question_key) &&
      (a.template_version ?? 1) === version.get(a.question_key) &&
      (a.state === "answered" || a.state === "unsure"),
  );
}

export function listStageNotice(studentId: string, studentName: string) {
  return {
    kind: "interview_list_stage_complete",
    title: `${studentName} finished stage 1 of the interview`,
    body: "Their college-list answers are ready. Recommend now scores colleges against them, and they can explore colleges and suggest schools for their list.",
    href: `/college-planning/recommend?student_id=${studentId}`,
  };
}

/**
 * The student's assigned counselors, or the firm's owners when none is
 * assigned. Read with the caller's client (same lookup as student messages).
 */
export async function listStageRecipients(
  db: SupabaseClient,
  firmId: string,
  studentId: string,
): Promise<string[]> {
  const assigned = await db
    .from("student_staff_assignments")
    .select("user_id")
    .eq("firm_id", firmId)
    .eq("student_id", studentId)
    .eq("assignment_type", "counselor");
  const ids = [...new Set((assigned.data ?? []).map((a) => a.user_id as string))];
  if (ids.length) return ids;
  const owners = await db
    .from("firm_memberships")
    .select("user_id")
    .eq("firm_id", firmId)
    .eq("status", "active")
    .eq("role", "firm_owner");
  return (owners.data ?? []).map((o) => o.user_id as string);
}
