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
  college.extend({
    kind: z.literal("plan"),
    updated_at: revision.shape.updated_at.optional(),
    private_interest: z.enum(["", "1", "2", "3", "4", "5"]).transform(value => value ? Number(value) : null),
    open_questions: z.string().max(2000),
  }),
]);

// Saves, notes and plans are private to the student, even after a college
// joins their official list. These actions never suggest a college to staff.
async function changeSavedCollege(kind: z.infer<typeof mutation>["kind"], form: FormData): Promise<Result> {
  if (!(form instanceof FormData)) return { error: "Choose a college and try again." };
  const input = mutation.safeParse({
    kind,
    college_id: form.get("college_id"),
    updated_at: form.get("updated_at") ?? undefined,
    note: form.get("note") ?? undefined,
    private_interest: form.get("private_interest"),
    open_questions: form.get("open_questions"),
  });
  if (!input.success) {
    if (input.error.issues.some((issue) => issue.code === "too_big"))
      return { error: kind === "plan"
        ? "Keep your open questions to 2,000 characters or fewer."
        : "Keep your private note to 2,000 characters or fewer." };
    return { error: "Check your saved college and try again. You may need to refresh the page." };
  }

  try {
    const ctx = await resolveUserAndFirm();
    if (!ctx) return { error: "Please sign in." };
    const db = getDb();
    const studentId = await requireOwnStudent(db, ctx);
    const change = input.data;
    const saved = db.from("student_saved_colleges");
    const owner = {
      firm_id: ctx.firmId,
      student_id: studentId,
      user_id: ctx.dbUserId,
      college_id: change.college_id,
    };
    // Each form writes only its own fields. A first save uses plain INSERT so
    // it cannot overwrite a concurrent save. Edits share the full DB revision.
    const fields = change.kind === "plan"
      ? { private_interest: change.private_interest, open_questions: change.open_questions }
      : change.kind === "remove" ? null : { note: change.note };
    const version = change.kind === "save" ? undefined : change.updated_at;
    const { data, error } = version === undefined
      ? await saved.insert({ ...owner, ...fields }).select("id")
      : await (fields ? saved.update(fields) : saved.delete())
          .match(owner).eq("updated_at", version).select("id");

    if (error?.code === "23505" && version === undefined)
      return { error: "You already saved this college. Refresh to see your latest changes." };
    if (error) return { error: "Unable to change your saved colleges. Please try again." };
    if (!data?.length)
      return { error: "This saved college changed or was removed. Refresh before trying again." };

    revalidatePath("/student-colleges");
    revalidatePath("/student-explore");
    revalidatePath("/student-explore/[collegeId]", "page");
    revalidatePath("/student-explore/compare");
    revalidatePath("/student-applications/college/[id]", "page");
    return { success: true };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: "Only the linked student can change saved colleges." };
    return { error: "Unable to change your saved colleges. Please try again." };
  }
}

const order = z.array(z.uuid()).min(1).max(100).refine((ids) => new Set(ids).size === ids.length);

/**
 * Save the student's own order for the colleges on their list (migration
 * 00079). The order lives on the student's private save rows, so it never
 * changes the counselor's order and no one else can read it.
 */
export async function saveCollegeOrder(collegeIds: string[]): Promise<Result> {
  const input = order.safeParse(collegeIds);
  if (!input.success) return { error: "Unable to save this order. Refresh and try again." };
  try {
    const ctx = await resolveUserAndFirm();
    if (!ctx) return { error: "Please sign in." };
    const db = getDb();
    const studentId = await requireOwnStudent(db, ctx);
    const owner = { firm_id: ctx.firmId, student_id: studentId, user_id: ctx.dbUserId };
    const [listed, existing] = await Promise.all([
      db.from("student_colleges").select("college_id")
        .eq("firm_id", ctx.firmId).eq("student_id", studentId).neq("status", "removed"),
      db.from("student_saved_colleges").select("college_id").match(owner).in("college_id", input.data),
    ]);
    if (listed.error || existing.error) return { error: "Unable to save this order. Please try again." };
    // Only colleges on the student's active list can be placed.
    const onList = new Set(listed.data.map((row) => row.college_id as string));
    if (!input.data.every((id) => onList.has(id)))
      return { error: "Your list changed. Refresh before rearranging it." };
    const saved = new Set(existing.data.map((row) => row.college_id as string));
    const positions = input.data.map((college_id, list_position) => ({ college_id, list_position }));
    const fresh = positions.filter((row) => !saved.has(row.college_id)).map((row) => ({ ...owner, ...row }));
    const results = await Promise.all([
      ...(fresh.length ? [db.from("student_saved_colleges").insert(fresh)] : []),
      ...positions.filter((row) => saved.has(row.college_id)).map(({ college_id, list_position }) =>
        db.from("student_saved_colleges").update({ list_position }).match({ ...owner, college_id })),
    ]);
    if (results.some((result) => result.error)) return { error: "Unable to save this order. Please try again." };
    revalidatePath("/student-colleges");
    return { success: true };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: "Only the linked student can rearrange this list." };
    return { error: "Unable to save this order. Please try again." };
  }
}

export async function saveCollege(form: FormData): Promise<Result> {
  return changeSavedCollege("save", form);
}

export async function updateSavedCollegeNote(form: FormData): Promise<Result> {
  return changeSavedCollege("update", form);
}

export async function saveCollegePlan(form: FormData): Promise<Result> {
  return changeSavedCollege("plan", form);
}

export async function removeSavedCollege(form: FormData): Promise<Result> {
  return changeSavedCollege("remove", form);
}
