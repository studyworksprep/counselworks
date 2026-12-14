import type { SupabaseClient } from "@supabase/supabase-js";
import { AuthorizationError, requireStudentAccess, type ActorContext } from "./authorize";

/**
 * Student college suggestions (migration 00075). Mirrors the database guard:
 * the student suggests for themself after finishing stage 1 of the interview;
 * an owner, admin or assigned counselor decides. Parents have no access.
 */
export const COLLEGE_SUGGESTION_DECIDER_ROLES = ["firm_owner", "firm_admin", "counselor"] as const;

export function canDecideCollegeSuggestions(role: string): boolean {
  return (COLLEGE_SUGGESTION_DECIDER_ROLES as readonly string[]).includes(role);
}

/** The signed-in student's own student id, or an authorization error. */
export async function requireOwnStudent(db: SupabaseClient, ctx: ActorContext): Promise<string> {
  if (ctx.role !== "student") throw new AuthorizationError("Only students can suggest colleges");
  const { data, error } = await db
    .from("students")
    .select("id")
    .eq("firm_id", ctx.firmId)
    .eq("user_id", ctx.dbUserId)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Unable to load your student record");
  if (!data) throw new AuthorizationError("Student not found");
  return data.id as string;
}

/** True once the student has finished (checkpointed) stage 1 of their interview. */
export async function hasFinishedListStage(
  db: SupabaseClient,
  firmId: string,
  studentId: string,
  studentUserId: string,
): Promise<boolean> {
  const { data, error } = await db
    .from("student_interview_checkpoints")
    .select("stage")
    .eq("firm_id", firmId)
    .eq("student_id", studentId)
    .eq("respondent_user_id", studentUserId)
    .eq("stage", 1)
    .maybeSingle();
  if (error) throw new Error("Unable to check interview progress");
  return !!data;
}

/** Staff who may add or decline a student's suggestion. */
export async function requireSuggestionDecision(
  db: SupabaseClient,
  ctx: ActorContext,
  studentId: string,
): Promise<void> {
  if (!canDecideCollegeSuggestions(ctx.role)) throw new AuthorizationError("Student not found");
  await requireStudentAccess(db, ctx, studentId);
}
