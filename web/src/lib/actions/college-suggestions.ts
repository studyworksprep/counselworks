"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import { resolveUserAndFirm } from "../auth/resolve";
import { AuthorizationError } from "../auth/authorize";
import { hasFinishedListStage, requireOwnStudent, requireSuggestionDecision } from "../auth/college-suggestions";
import { insertStudentCollege } from "../colleges/add-to-list";
import { COLLEGE_LIST_CATEGORY_VALUES } from "../constants/colleges";
import { listStageRecipients } from "../notifications/interview-milestones";

type Result = { success: true } | { error: string };

function text(form: FormData, key: string) {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

function refresh(studentId: string) {
  revalidatePath("/student-explore");
  revalidatePath("/student-explore/[collegeId]", "page");
  revalidatePath("/student-explore/compare");
  revalidatePath("/student-colleges");
  revalidatePath(`/students/${studentId}/colleges`);
}

function failure(error: unknown, fallback: string): Result {
  if (error instanceof AuthorizationError) return { error: error.message };
  console.error("College suggestion failed", error instanceof Error ? error.message : "Database operation");
  return { error: fallback };
}

/** A database guard message the person can act on, or a generic one. */
function databaseMessage(message: string, fallback: string) {
  const known = ["Finish stage 1 of the interview first", "This college is already on your list", "Add the college to the list first"];
  return known.find((m) => message.includes(m)) ?? fallback;
}

const suggestSchema = z.object({ collegeId: z.uuid(), note: z.string().trim().max(1000) });

/** A student suggests a catalog college for their list (after finishing stage 1). */
export async function suggestCollege(form: FormData): Promise<Result> {
  const input = suggestSchema.safeParse({ collegeId: text(form, "college_id"), note: text(form, "note") });
  if (!input.success) return { error: "Choose a college. Keep the note under 1,000 characters." };
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Please sign in" };
  const db = getDb();
  try {
    const studentId = await requireOwnStudent(db, ctx);
    if (!(await hasFinishedListStage(db, ctx.firmId, studentId, ctx.dbUserId)))
      return { error: "Finish stage 1 of your interview to suggest colleges." };
    const [college, student] = await Promise.all([
      db.from("colleges").select("id, name").eq("id", input.data.collegeId).maybeSingle(),
      db.from("students").select("first_name, last_name").eq("firm_id", ctx.firmId).eq("id", studentId).maybeSingle(),
    ]);
    if (college.error || !college.data) return { error: "That college is not in the catalog." };
    const collegeName = college.data.name as string;
    const existing = await db
      .from("student_college_suggestions")
      .select("id, status")
      .eq("firm_id", ctx.firmId)
      .eq("student_id", studentId)
      .eq("college_id", input.data.collegeId)
      .maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data && ["pending", "added"].includes(existing.data.status as string))
      return { error: existing.data.status === "pending" ? "You already suggested this college." : "This college is already on your list." };
    const saved = existing.data
      ? await db
          .from("student_college_suggestions")
          // Earlier decision cleared here too: see insertStudentCollege.
          .update({ status: "pending", note: input.data.note, decided_by_user_id: null, decided_at: null, decision_note: "", student_college_id: null })
          .eq("firm_id", ctx.firmId)
          .eq("id", existing.data.id)
          .eq("status", existing.data.status)
          .select("id")
      : await db
          .from("student_college_suggestions")
          .insert({ firm_id: ctx.firmId, student_id: studentId, college_id: input.data.collegeId, suggested_by_user_id: ctx.dbUserId, note: input.data.note })
          .select("id");
    if (saved.error) return { error: databaseMessage(saved.error.message, "Unable to send the suggestion. Reload and try again.") };
    if (!saved.data?.length) return { error: "This suggestion changed in another window. Reload and try again." };
    const name = [student.data?.first_name, student.data?.last_name].filter(Boolean).join(" ") || "Your student";
    const recipients = await listStageRecipients(db, ctx.firmId, studentId);
    if (recipients.length) {
      const sent = await db.from("notifications").insert(
        recipients.map((user_id) => ({
          firm_id: ctx.firmId,
          user_id,
          kind: "college_suggestion",
          title: `${name} suggested ${collegeName}`,
          body: input.data.note ? `“${input.data.note.slice(0, 140)}” Add it to the list or decline it.` : "Add it to the list or decline it.",
          href: `/students/${studentId}/colleges#student-suggestions`,
        })),
      );
      // The suggestion is saved and shows on the list page; a missed bell notice is not fatal.
      if (sent.error) console.error("Suggestion notice failed", sent.error.message);
    }
    refresh(studentId);
    return { success: true };
  } catch (error) {
    return failure(error, "Unable to send the suggestion. Reload and try again.");
  }
}

/** A student withdraws a suggestion the counselor has not decided yet. */
export async function withdrawCollegeSuggestion(form: FormData): Promise<Result> {
  const id = z.uuid().safeParse(text(form, "id"));
  const submittedAt = z.iso.datetime({ offset: true }).safeParse(text(form, "submitted_at"));
  if (!id.success || !submittedAt.success) return { error: "Reload to see the latest suggestion." };
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Please sign in" };
  const db = getDb();
  try {
    const studentId = await requireOwnStudent(db, ctx);
    const { data, error } = await db
      .from("student_college_suggestions")
      .update({ status: "withdrawn" })
      .eq("firm_id", ctx.firmId)
      .eq("student_id", studentId)
      .eq("id", id.data)
      .eq("submitted_at", submittedAt.data)
      .eq("status", "pending")
      .select("id");
    if (error) return { error: databaseMessage(error.message, "Unable to withdraw. Reload and try again.") };
    if (!data?.length) return { error: "Your counselor already answered this suggestion. Reload to see it." };
    refresh(studentId);
    return { success: true };
  } catch (error) {
    return failure(error, "Unable to withdraw. Reload and try again.");
  }
}

const decideSchema = z.discriminatedUnion("decision", [
  z.object({ id: z.uuid(), studentId: z.uuid(), decision: z.literal("add"), category: z.string(), note: z.string().trim().max(1000) }),
  z.object({ id: z.uuid(), studentId: z.uuid(), decision: z.literal("decline"), note: z.string().trim().max(1000) }),
]);

/** An owner, admin or assigned counselor adds a suggested college to the list or declines it. */
export async function decideCollegeSuggestion(form: FormData): Promise<Result> {
  const input = decideSchema.safeParse({
    id: text(form, "id"),
    studentId: text(form, "student_id"),
    decision: text(form, "decision"),
    category: text(form, "category"),
    note: text(form, "note"),
  });
  if (!input.success) return { error: "Choose add or decline. Keep the note under 1,000 characters." };
  const p = input.data;
  const submittedAt = z.iso.datetime({ offset: true }).safeParse(text(form, "submitted_at"));
  if (!submittedAt.success) return { error: "Reload to see the latest suggestion." };
  // Explicit decision, not a silent default (fix plan 7.9): adding needs a category.
  if (p.decision === "add" && !COLLEGE_LIST_CATEGORY_VALUES.has(p.category))
    return { error: "Choose a list category (safety through far reach)" };
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Please sign in" };
  const db = getDb();
  try {
    await requireSuggestionDecision(db, ctx, p.studentId);
    const suggestion = await db
      .from("student_college_suggestions")
      .select("id, college_id, status, suggested_by_user_id, colleges(name)")
      .eq("firm_id", ctx.firmId)
      .eq("student_id", p.studentId)
      .eq("id", p.id)
      .eq("submitted_at", submittedAt.data)
      .maybeSingle();
    if (suggestion.error) throw new Error(suggestion.error.message);
    if (!suggestion.data) return { error: "Suggestion not found" };
    if (suggestion.data.status !== "pending") return { error: "This suggestion was already answered or withdrawn. Reload to see it." };
    const collegeRaw = suggestion.data.colleges as { name: string } | { name: string }[] | null;
    const collegeName = (Array.isArray(collegeRaw) ? collegeRaw[0]?.name : collegeRaw?.name) ?? "the college";
    if (p.decision === "add") {
      // insertStudentCollege marks this pending suggestion added, with the note, and links the new row.
      const added = await insertStudentCollege(db, ctx, {
        studentId: p.studentId,
        collegeId: suggestion.data.college_id as string,
        category: p.category,
        roundType: null,
        intendedMajor: null,
        suggestion: { id: p.id, submittedAt: submittedAt.data, note: p.note },
      });
      if (added.error !== undefined) return { error: added.error };
    } else {
      const { data, error } = await db
        .from("student_college_suggestions")
        // Decider set here too: see insertStudentCollege.
        .update({ status: "declined", decision_note: p.note, decided_by_user_id: ctx.dbUserId, decided_at: new Date().toISOString() })
        .eq("firm_id", ctx.firmId)
        .eq("id", p.id)
        .eq("submitted_at", submittedAt.data)
        .eq("status", "pending")
        .select("id");
      if (error) return { error: databaseMessage(error.message, "Unable to decline. Reload and try again.") };
      if (!data?.length) return { error: "This suggestion was already answered or withdrawn. Reload to see it." };
    }
    const sent = await db.from("notifications").insert({
      firm_id: ctx.firmId,
      user_id: suggestion.data.suggested_by_user_id,
      kind: "college_suggestion_decided",
      title: p.decision === "add" ? `${collegeName} was added to your college list` : `${collegeName} was not added to your list`,
      body: p.note ? p.note.slice(0, 280) : p.decision === "add" ? "Your counselor added the college you suggested." : "Your counselor decided not to add it for now.",
      href: `/student-colleges?tab=counselor#suggestion-${p.id}`,
    });
    if (sent.error) console.error("Suggestion decision notice failed", sent.error.message);
    refresh(p.studentId);
    return { success: true };
  } catch (error) {
    return failure(error, "Unable to save the decision. Reload and try again.");
  }
}
