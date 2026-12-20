"use server";

import { revalidateCollegeWorkspaces } from "../colleges/revalidate";
import { insertStudentCollege } from "../colleges/add-to-list";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requireStaff, requireStudentAccess } from "../auth/authorize";
import { getDb, createServerClient } from "../db/client";
import { canSyncScorecard } from "../constants/roles";
import { resolveUserAndFirm } from "../auth/resolve";
import { COLLEGE_LIST_CATEGORY_VALUES } from "../constants/colleges";
import {
  searchScorecard,
  getScorecardById,
  scorecardToColumns,
  scorecardLocationFill,
  SCORECARD_SYNC_SELECT,
} from "../scorecard/client";

// ---- Student college list management ----

const COLLEGE_LIST_CATEGORIES = COLLEGE_LIST_CATEGORY_VALUES;

export async function addStudentCollege(formData: FormData) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const studentId = formData.get("student_id") as string;
  const collegeId = formData.get("college_id") as string;
  const category = (formData.get("category") as string) || "";
  const roundType = (formData.get("round_type") as string) || null;
  const intendedMajor = (formData.get("intended_major") as string) || null;

  if (!z.uuid().safeParse(studentId).success || !z.uuid().safeParse(collegeId).success) {
    return { error: "Student and college are required" };
  }
  // Explicit decision, not a silent default (fix plan 7.9): every add form
  // requires a category, so a missing one is a bug — fail loudly.
  if (!COLLEGE_LIST_CATEGORIES.has(category)) {
    return { error: "Choose a list category (safety through far reach)" };
  }

  const db = getDb();
  try {
    requireStaff(ctx);
    await requireStudentAccess(db, ctx, studentId);
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: "Student not found" };
    throw error;
  }
  return insertStudentCollege(db, ctx, { studentId, collegeId, category, roundType, intendedMajor });
}

/**
 * Staff access to the given list entries, or null. Checking firm_id alone
 * is not authorization: without this any signed-in member of the firm,
 * including a student or parent, could edit, delete or reorder a list.
 */
async function staffListEntries(
  db: ReturnType<typeof getDb>,
  ctx: NonNullable<Awaited<ReturnType<typeof resolveUserAndFirm>>>,
  ids: string[],
): Promise<string[] | null> {
  const unique = [...new Set(ids)];
  if (!unique.length || unique.length > 200 || !unique.every((id) => z.uuid().safeParse(id).success)) return null;
  try {
    requireStaff(ctx);
    const { data, error } = await db.from("student_colleges")
      .select("id, student_id").eq("firm_id", ctx.firmId).in("id", unique);
    if (error || data?.length !== unique.length) return null;
    const students = [...new Set(data.map((row) => row.student_id as string))];
    for (const studentId of students) await requireStudentAccess(db, ctx, studentId);
    return students;
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
}

export async function updateStudentCollege(
  studentCollegeId: string,
  formData: FormData
) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const updates: Record<string, unknown> = {
    updated_by_user_id: ctx.dbUserId,
    updated_at: new Date().toISOString(),
  };

  const fields = [
    "category",
    "round_type",
    "intended_major",
    "interest_level",
    "counselor_fit_rating",
    "status",
    "notes",
  ];

  for (const field of fields) {
    const value = formData.get(field);
    if (value !== null) {
      updates[field] =
        field === "interest_level" || field === "counselor_fit_rating"
          ? parseInt(value as string) || null
          : value || null;
    }
  }

  // A college the student added arrives "unclassified" (migration 00080).
  // Staff choose a real category; the form cannot save one silently.
  if ("category" in updates && !COLLEGE_LIST_CATEGORIES.has(String(updates.category ?? ""))) {
    return { error: "Choose a list category (safety through far reach)" };
  }

  const db = getDb();
  const students = await staffListEntries(db, ctx, [studentCollegeId]);
  if (!students) return { error: "College list entry not found" };
  const sc = { student_id: students[0] };

  const { error } = await db
    .from("student_colleges")
    .update(updates)
    .eq("id", studentCollegeId)
    .eq("firm_id", ctx.firmId);

  if (error) {
    console.error("Failed to update student college:", error);
    return { error: "Failed to update college list entry" };
  }

  revalidateCollegeWorkspaces();
  revalidatePath("/college-planning");
  // Portal college-list views (rule 2).
  revalidatePath("/student-colleges");
  revalidatePath("/family-colleges");
  revalidatePath(`/students/${sc.student_id}/colleges`);
  return { success: true };
}

export async function removeStudentCollege(studentCollegeId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const db = getDb();
  const students = await staffListEntries(db, ctx, [studentCollegeId]);
  if (!students) return { error: "College list entry not found" };
  const sc = { student_id: students[0] };

  const { error } = await db
    .from("student_colleges")
    .delete()
    .eq("id", studentCollegeId)
    .eq("firm_id", ctx.firmId);

  if (error) return { error: "Failed to remove college from list" };

  revalidateCollegeWorkspaces();
  revalidatePath("/college-planning");
  // Portal college-list views (rule 2).
  revalidatePath("/student-colleges");
  revalidatePath("/family-colleges");
  revalidatePath("/student-explore");
  if (sc) revalidatePath(`/students/${sc.student_id}/colleges`);
  return { success: true };
}

export async function reorderStudentColleges(orderedIds: string[]) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const db = getDb();
  if (!Array.isArray(orderedIds) || !(await staffListEntries(db, ctx, orderedIds))) return { error: "Failed to reorder list" };

  const updates = orderedIds.map((id, index) =>
    db
      .from("student_colleges")
      .update({ sort_order: index, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("firm_id", ctx.firmId)
  );

  const results = await Promise.all(updates);
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("Failed to reorder:", failed.error);
    return { error: "Failed to reorder list" };
  }

  revalidateCollegeWorkspaces();
  revalidatePath("/college-planning");
  // Portal college-list views (rule 2).
  revalidatePath("/student-colleges");
  revalidatePath("/family-colleges");
  return { success: true };
}

// ---- Scorecard data sync ----

export async function syncCollegeScorecard(collegeId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  if (!canSyncScorecard(ctx.role)) return { error: "You need staff editing access to sync college data." };

  // Service role (allowlisted): writes the global colleges catalog, which
  // deliberately has no client write policies. Gated by staff resolution above.
  const db = createServerClient();

  const { data: college } = await db
    .from("colleges")
    .select(SCORECARD_SYNC_SELECT)
    .eq("id", collegeId)
    .single();

  if (!college) return { error: "College not found" };

  let result;
  try {
    if (college.scorecard_id) {
      // Deterministic lookup by IPEDS ID
      result = await getScorecardById(college.scorecard_id);
    } else {
      // Fallback: search by name, take first match
      const results = await searchScorecard(college.name);
      result = results[0] ?? null;
    }
  } catch (e) {
    console.error("Scorecard API error:", e);
    return { error: "Failed to connect to College Scorecard API" };
  }

  if (!result) {
    return { error: "No match found in College Scorecard" };
  }

  const columns = { ...scorecardToColumns(result), ...scorecardLocationFill(college, result) };

  const { data: saved, error } = await db
    .from("colleges")
    .update(columns)
    .eq("id", collegeId)
    .eq("updated_at", college.updated_at)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Failed to save scorecard data:", error);
    return { error: "Failed to save scorecard data" };
  }
  if (!saved) return { error: "College changed during sync. Reload and try again." };
  revalidatePath("/student-explore");

  revalidateCollegeWorkspaces();
  revalidatePath("/college-planning");
  // Portal college-list views (rule 2).
  revalidatePath("/student-colleges");
  revalidatePath("/family-colleges");
  revalidatePath(`/college-planning/${collegeId}`);
  return { success: true, scorecardId: result.id };
}

// ---- College research notes ----

export async function addCollegeResearchNote(formData: FormData) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const studentCollegeId = formData.get("student_college_id") as string;
  const title = (formData.get("title") as string)?.trim() || null;
  const body = (formData.get("body") as string)?.trim();

  if (!studentCollegeId || !body) {
    return { error: "Student-college and note body are required" };
  }

  const db = getDb();

  // Verify the student_college belongs to this firm
  const { data: sc } = await db
    .from("student_colleges")
    .select("id, student_id, college_id")
    .eq("id", studentCollegeId)
    .eq("firm_id", ctx.firmId)
    .single();

  if (!sc) return { error: "College list entry not found" };

  const { error } = await db.from("notes").insert({
    firm_id: ctx.firmId,
    student_id: sc.student_id,
    student_college_id: studentCollegeId,
    note_type: "college_research",
    title,
    body,
    // Deliberate default: college research notes are counselor work product
    // and never surface in portals.
    visibility_scope: "staff",
    created_by_user_id: ctx.dbUserId,
    updated_by_user_id: ctx.dbUserId,
  });

  if (error) {
    console.error("Failed to add research note:", error);
    return { error: "Failed to add note" };
  }

  revalidatePath(`/college-planning/${sc.college_id}`);
  return { success: true };
}

// ---- Bulk scorecard sync ----
// The bulk sync now uses a polling-based batch API route at
// /api/colleges/bulk-sync instead of Inngest background jobs.
// See sync-client.tsx for the polling implementation.

/** The student's college-list entries as select options (for essay linking). */
export async function listStudentCollegesForSelect(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" as const };

  const db = getDb();
  const { data } = await db
    .from("student_colleges")
    .select("id, colleges:college_id(name)")
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .neq("status", "removed");
  return {
    colleges: (data ?? []).map((sc) => ({
      id: sc.id,
      name:
        ((sc as Record<string, unknown>).colleges as { name: string } | null)
          ?.name ?? "Unknown college",
    })),
  };
}
