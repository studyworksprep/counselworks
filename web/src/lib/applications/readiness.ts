import { dateOnly, offsetDate } from "../tasks/due-date";

/**
 * Where a student's application readiness lives on each surface. It is no
 * longer a page of its own: it is the applications list, whose rows open to
 * the checklist, writing and tasks for each college.
 */
export function applicationReadinessPath(
  studentId: string,
  surface: "staff" | "student" | "family",
): string {
  return surface === "staff"
    ? `/students/${studentId}/applications`
    : surface === "student"
      ? "/student-applications"
      : `/family-applications#student-${studentId}`;
}

/** Compare all-day deadlines with the firm's calendar day, not UTC midnight. */
export function deadlineAttention(
  deadline: string | null,
  today: string,
  stage: string | null,
) {
  if (
    !deadline ||
    !dateOnly.safeParse(today).success ||
    ["submitted", "under_review", "decision_received", "withdrawn"].includes(
      stage ?? "",
    )
  )
    return null;
  const date = deadline.slice(0, 10);
  if (!dateOnly.safeParse(date).success) return null;
  if (date < today) return "Past due";
  if (date <= offsetDate(today, 14)) return "Due soon";
  return null;
}
