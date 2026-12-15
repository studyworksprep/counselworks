import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActorContext } from "../auth/authorize";
import { revalidateCollegeWorkspaces } from "./revalidate";
import { canDecideCollegeSuggestions } from "../auth/college-suggestions";

/**
 * The one write path for a new student_colleges row. Not an action and does
 * not authorize: callers (addStudentCollege, decideCollegeSuggestion) check
 * staff access to the student first. The database creates verified,
 * entry-year-matched supplements atomically with the row.
 */
export async function insertStudentCollege(
  db: SupabaseClient,
  ctx: ActorContext,
  input: { studentId: string; collegeId: string; category: string; roundType: string | null; intendedMajor: string | null; suggestionNote?: string },
): Promise<{ id: string; error?: undefined } | { id?: undefined; error: string }> {
  const { data, error } = await db
    .from("student_colleges")
    .insert({
      firm_id: ctx.firmId,
      student_id: input.studentId,
      college_id: input.collegeId,
      category: input.category,
      round_type: input.roundType,
      intended_major: input.intendedMajor,
      status: "researching",
      created_by_user_id: ctx.dbUserId,
      updated_by_user_id: ctx.dbUserId,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { error: "This college is already on the student's list" };
    console.error("Failed to add student college:", error);
    return { error: "Failed to add college to list" };
  }
  // A student's pending suggestion for this college is now answered.
  if (canDecideCollegeSuggestions(ctx.role)) {
    const resolved = await db
      .from("student_college_suggestions")
      // The decider is written here as well as by the guard trigger: under
      // the service-role client the trigger returns early, and the table's
      // check constraint rejects a decision that has no decider.
      .update({
        status: "added",
        student_college_id: data.id,
        decision_note: input.suggestionNote ?? "",
        decided_by_user_id: ctx.dbUserId,
        decided_at: new Date().toISOString(),
      })
      .eq("firm_id", ctx.firmId)
      .eq("student_id", input.studentId)
      .eq("college_id", input.collegeId)
      .eq("status", "pending");
    if (resolved.error) console.error("Failed to mark the student's suggestion added:", resolved.error.message);
  }
  revalidateCollegeWorkspaces();
  revalidatePath("/college-planning");
  // Portal college-list views (rule 2).
  revalidatePath("/student-colleges");
  revalidatePath("/family-colleges");
  revalidatePath("/student-explore");
  revalidatePath("/applications");
  revalidatePath(`/students/${input.studentId}/colleges`);
  revalidatePath("/essays");
  revalidatePath("/student-essays");
  revalidatePath(`/students/${input.studentId}/essays`);
  return { id: data.id as string };
}
