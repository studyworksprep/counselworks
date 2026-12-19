"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthorizationError } from "../auth/authorize";
import { requireOwnStudent } from "../auth/college-suggestions";
import { resolveUserAndFirm } from "../auth/resolve";
import { readCollegeCatalog } from "../colleges/catalog";
import { searchColleges } from "../colleges/catalog-search";
import { revalidateCollegeWorkspaces } from "../colleges/revalidate";
import { getDb } from "../db/client";
import { notifyStudentListChange } from "../notifications/student-list";

export type AddableCollege = {
  id: string;
  name: string;
  location: string;
  /** Why it cannot be added, when it cannot. */
  state: "addable" | "listed" | "removed" | "pending";
};

type CatalogRow = { id: string; name: string; city: string | null; state_region: string | null };

/**
 * Catalog search for the "Add college" box on My College List. Returns the
 * few best matches with whether each can be added, so the student never
 * leaves the page to find a school. Students only; the catalog is public
 * data and the list state is the student's own.
 */
export async function searchCollegesToAdd(term: string): Promise<{ results: AddableCollege[] } | { error: string }> {
  const query = Array.from(typeof term === "string" ? term.trim() : "").slice(0, 150).join("");
  if (query.length < 2) return { results: [] };
  try {
    const ctx = await resolveUserAndFirm();
    if (!ctx) return { error: "Please sign in." };
    const db = getDb();
    const studentId = await requireOwnStudent(db, ctx);
    const [catalog, listed, pending] = await Promise.all([
      readCollegeCatalog<CatalogRow>((from, to, options) =>
        db.from("colleges").select("id, name, city, state_region", options).order("name").order("id").range(from, to)),
      db.from("student_colleges").select("college_id, status").eq("firm_id", ctx.firmId).eq("student_id", studentId),
      db.from("student_college_suggestions").select("college_id")
        .eq("firm_id", ctx.firmId).eq("student_id", studentId).eq("status", "pending"),
    ]);
    if (listed.error || pending.error) return { error: "Unable to search colleges. Please try again." };
    const onList = new Map(listed.data.map((row) => [row.college_id as string, row.status as string]));
    const waiting = new Set(pending.data.map((row) => row.college_id as string));
    return {
      results: searchColleges(catalog, query).slice(0, 8).map((college) => ({
        id: college.id,
        name: college.name,
        location: [college.city, college.state_region].filter(Boolean).join(", "),
        state: onList.get(college.id) === "removed" ? "removed"
          : onList.has(college.id) ? "listed" : waiting.has(college.id) ? "pending" : "addable",
      })),
    };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: "Only the linked student can add colleges." };
    return { error: "Unable to search colleges. Please try again." };
  }
}

const REFUSALS: [string, string][] = [
  ["College already listed", "This college is already on your list."],
  ["College was removed", "This college was removed from your list. Ask your counselor to add it back."],
  ["Suggestion pending", "This college is waiting on your counselor. Withdraw the suggestion to add it yourself."],
  ["College not found", "That college is not in the catalog."],
  ["Not authorized", "Only the linked student can add colleges."],
];

/**
 * A student adds a catalog college to their own list (migration 00080). The
 * database function re-checks that the caller is the linked student and
 * writes the entry as "unclassified" for the counselor to categorize; the
 * counselor is notified. Nothing here can touch another student's list.
 */
export async function addCollegeToMyList(collegeId: string): Promise<{ id: string } | { error: string }> {
  if (!z.uuid().safeParse(collegeId).success) return { error: "Choose a college and try again." };
  try {
    const ctx = await resolveUserAndFirm();
    if (!ctx) return { error: "Please sign in." };
    const db = getDb();
    const studentId = await requireOwnStudent(db, ctx);
    const { data, error } = await db.rpc("student_add_college", {
      p_firm: ctx.firmId, p_actor: ctx.dbUserId, p_college: collegeId,
    });
    if (error || !data) {
      const known = REFUSALS.find(([code]) => error?.message.includes(code));
      if (!known) console.error("Student add to list failed:", error?.message);
      return { error: known?.[1] ?? "Unable to add this college. Please try again." };
    }
    const college = await db.from("colleges").select("name").eq("id", collegeId).maybeSingle();
    const name = (college.data?.name as string | undefined) ?? "a college";
    await notifyStudentListChange(db, ctx.firmId, studentId, {
      kind: "student_added_college",
      title: (student) => `${student} added ${name} to their list`,
      body: "It has no category yet. Choose one on the student's college list.",
      href: `/students/${studentId}/colleges`,
    });
    revalidateCollegeWorkspaces();
    revalidatePath("/college-planning");
    revalidatePath("/student-explore");
    revalidatePath(`/students/${studentId}/colleges`);
    return { id: data as string };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: "Only the linked student can add colleges." };
    return { error: "Unable to add this college. Please try again." };
  }
}
