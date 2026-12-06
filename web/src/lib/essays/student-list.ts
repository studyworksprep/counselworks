/**
 * How the student's own essay list is ordered: what needs the student first,
 * then work in progress, then what is waiting on the counselor, then finished
 * essays. Statuses come from the shared essay status enum
 * (`lib/constants/essays.ts`); an unknown status is treated as in progress so
 * an essay is never hidden.
 */
export const STUDENT_ESSAY_GROUPS = [
  {
    key: "needs_you",
    title: "Needs your revision",
    description: "Your counselor asked for changes.",
    statuses: ["revision_requested"],
  },
  {
    key: "in_progress",
    title: "In progress",
    description: "Drafts you are still writing.",
    statuses: ["draft"],
  },
  {
    key: "with_counselor",
    title: "With your counselor",
    description: "Submitted and waiting for review.",
    statuses: ["in_review"],
  },
  {
    key: "finished",
    title: "Finished",
    description: "Approved or final essays.",
    statuses: ["approved", "final"],
  },
] as const;

export type StudentEssayGroupKey = (typeof STUDENT_ESSAY_GROUPS)[number]["key"];

export function studentEssayGroup(status: string): StudentEssayGroupKey {
  return (
    STUDENT_ESSAY_GROUPS.find((group) =>
      (group.statuses as readonly string[]).includes(status),
    )?.key ?? "in_progress"
  );
}

/** Non-empty groups in display order, most recently updated first within each. */
export function groupStudentEssays<
  T extends { status: string; updated_at: string },
>(essays: T[]) {
  return STUDENT_ESSAY_GROUPS.map((group) => ({
    ...group,
    essays: essays
      .filter((essay) => studentEssayGroup(essay.status) === group.key)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
  })).filter((group) => group.essays.length > 0);
}

export function countWords(text: string | null | undefined): number {
  return (text ?? "").trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Essays the student should open next: a requested revision, or an unfinished
 * essay with a counselor comment waiting. Revisions come first.
 */
export function essaysNeedingStudent<
  T extends { status: string; updated_at: string; open_comment_count: number },
>(essays: T[]): T[] {
  const revision = (essay: T) => (essay.status === "revision_requested" ? 0 : 1);
  return essays
    .filter(
      (essay) =>
        essay.status === "revision_requested" ||
        (essay.open_comment_count > 0 &&
          studentEssayGroup(essay.status) !== "finished"),
    )
    .sort(
      (a, b) =>
        revision(a) - revision(b) || b.updated_at.localeCompare(a.updated_at),
    );
}
