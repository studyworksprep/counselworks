"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthorizationError } from "../auth/authorize";
import { requireOwnStudent } from "../auth/college-suggestions";
import { resolveUserAndFirm } from "../auth/resolve";
import { getDb } from "../db/client";

type Result = { success: true } | { error: string };

const college = z.object({ college_id: z.uuid() });
const revision = college.extend({ updated_at: z.iso.datetime({ offset: true }) });
const note = z.string().max(2000);
const mutation = z.discriminatedUnion("kind", [
  college.extend({ kind: z.literal("save"), note: note.default("") }),
  revision.extend({ kind: z.literal("update"), note }),
  revision.extend({ kind: z.literal("remove") }),
]);

// Saving and taking notes are private to the student, even after a college
// joins their official list. Neither action suggests a college to staff.
async function changeSavedCollege(kind: z.infer<typeof mutation>["kind"], form: FormData): Promise<Result> {
  if (!(form instanceof FormData)) return { error: "Choose a college and try again." };
  const input = mutation.safeParse({
    kind,
    college_id: form.get("college_id"),
    updated_at: form.get("updated_at"),
    note: form.get("note") ?? undefined,
  });
  if (!input.success) {
    if (input.error.issues.some((issue) => issue.code === "too_big"))
      return { error: "Keep your private note to 2,000 characters or fewer." };
    return { error: "Check your saved college and try again. You may need to refresh the page." };
  }

  try {
    const ctx = await resolveUserAndFirm();
    if (!ctx) return { error: "Please sign in." };
    const db = getDb();
    const studentId = await requireOwnStudent(db, ctx);
    const change = input.data;
    const saved = db.from("student_saved_colleges");
    // Plain INSERT protects existing notes if two tabs try to save at once.
    // The database advances updated_at. Keep its full precision for the check.
    const { data, error } = change.kind === "save"
      ? await saved.insert({
          firm_id: ctx.firmId,
          student_id: studentId,
          user_id: ctx.dbUserId,
          college_id: change.college_id,
          note: change.note,
        }).select("id")
      : await (change.kind === "update" ? saved.update({ note: change.note }) : saved.delete())
          .eq("firm_id", ctx.firmId)
          .eq("student_id", studentId)
          .eq("user_id", ctx.dbUserId)
          .eq("college_id", change.college_id)
          .eq("updated_at", change.updated_at)
          .select("id");

    if (error?.code === "23505" && change.kind === "save")
      return { error: "You already saved this college. Refresh to see your existing note." };
    if (error) return { error: "Unable to change your saved colleges. Please try again." };
    if (!data?.length)
      return { error: "This saved college changed or was removed. Refresh before trying again." };

    revalidatePath("/student-colleges");
    revalidatePath("/student-explore");
    revalidatePath("/student-explore/[collegeId]", "page");
    revalidatePath("/student-explore/compare");
    revalidatePath("/student-colleges/[id]", "page");
    return { success: true };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: "Only the linked student can change saved colleges." };
    return { error: "Unable to change your saved colleges. Please try again." };
  }
}

export async function saveCollege(form: FormData): Promise<Result> {
  return changeSavedCollege("save", form);
}

export async function updateSavedCollegeNote(form: FormData): Promise<Result> {
  return changeSavedCollege("update", form);
}

export async function removeSavedCollege(form: FormData): Promise<Result> {
  return changeSavedCollege("remove", form);
}
