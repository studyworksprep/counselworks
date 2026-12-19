import { deadlineStatus, relativeDeadline } from "../applications/season";
import { decisionWorkspacePath } from "../applications/decisions";
import { followThroughPath } from "../applications/follow-through";
import { applicationReviewPath } from "../applications/final-review";
import {
  AWAITING_DECISION_STAGE_VALUES, ROUND_SHORT_LABELS, STAGE_LABELS, parseChecklist, submissionState,
} from "../constants/applications";
import { COLLEGE_LIST_CATEGORY_LABELS, COLLEGE_LIST_STATUS_LABELS } from "../constants/colleges";
import { displayCategory } from "./list-guidance";

type School = {
  id: string;
  college_id: string;
  colleges: { name: string } | { name: string }[] | null;
  category: string | null;
  round_type: string | null;
  status: string;
};

type Application = {
  id: string;
  student_college_id: string;
  college_id: string;
  stage: string;
  submitted_at: string | null;
  application_type: string;
  deadline_at: string | null;
  deadline_source: string;
  checklist_json: unknown;
};

type Essay = { student_college_id: string | null; application_id: string | null; status: string };
type PrivatePlan = { college_id: string; private_interest: number | null; open_questions: string; updated_at: string };

function applicationProgress(app: Application, today: string) {
  const { stage } = app;
  const state = submissionState(app);
  const open = state === "open";
  const deadline = open ? deadlineStatus(app.deadline_at, today) : null;
  const checklist = open ? parseChecklist(app.checklist_json) : null;
  const next = AWAITING_DECISION_STAGE_VALUES.has(stage)
    ? { href: followThroughPath(app.id, "student"), label: "Follow-through" }
    : stage === "decision_received"
      ? { href: decisionWorkspacePath(app.id, "student"), label: "Decision & next steps" }
      : open && checklist?.every((item) => item.done)
        ? { href: applicationReviewPath(app.id, "student"), label: "Final review" }
        : null;
  return {
    href: `/student-applications#application-${app.id}`,
    status: state === "confirm" ? "Confirm submission with your counselor" : STAGE_LABELS[stage] ?? "Application",
    open,
    next,
    checklist: checklist && { done: checklist.filter((item) => item.done).length, total: checklist.length },
    deadline: deadline && {
      date: deadline.date,
      timing: relativeDeadline(deadline),
      kind: deadline.kind,
      source: app.deadline_source,
    },
  };
}

/** Project only student-facing fields. Never pass raw list rows, checklists,
 * engagement logs, essay drafts or private note text to the sortable list. */
export function buildCollegePlan(
  schools: School[], plans: PrivatePlan[], applications: Application[], essays: Essay[], today: string,
) {
  const saved = new Map(plans.map((plan) => [plan.college_id, plan]));
  const active = schools.filter((school) => school.status !== "removed");
  const collegeIds = new Map(active.map((school) => [school.id, school.college_id]));
  const linked = applications.filter((app) => collegeIds.get(app.student_college_id) === app.college_id);
  const bySchool = new Map(linked.map((app) => [app.student_college_id, app]));
  const byApplication = new Map(linked.map((app) => [app.id, app.student_college_id]));
  const writing = new Map<string, { ready: number; total: number }>();
  for (const essay of essays) {
    // Some drafts are linked only via application_id. Count each once and
    // ignore conflicting links instead of guessing which school owns it.
    const school = essay.application_id ? byApplication.get(essay.application_id) : essay.student_college_id;
    if (!school || !collegeIds.has(school) || (essay.student_college_id && essay.student_college_id !== school)) continue;
    const counts = writing.get(school) ?? { ready: 0, total: 0 };
    counts.total++;
    if (essay.status === "approved" || essay.status === "final") counts.ready++;
    writing.set(school, counts);
  }

  return active.map((school) => {
    const college = Array.isArray(school.colleges) ? school.colleges[0] : school.colleges;
    const plan = saved.get(school.college_id);
    const app = bySchool.get(school.id);
    const application = app ? applicationProgress(app, today) : null;
    const round = app?.application_type || school.round_type;
    return {
      id: school.id,
      collegeId: school.college_id,
      name: college?.name || "College name unavailable",
      category: COLLEGE_LIST_CATEGORY_LABELS[displayCategory(school.category)],
      status: application?.status ?? COLLEGE_LIST_STATUS_LABELS[school.status] ?? "On my list",
      applying: application?.open ?? (school.status === "applying"),
      researching: !app && (school.status === "researching" || school.status === "considering"),
      round: round ? ROUND_SHORT_LABELS[round] ?? round.toUpperCase() : null,
      application,
      writing: writing.get(school.id) ?? null,
      interest: plan?.private_interest ?? null,
      questions: plan?.open_questions ?? "",
      revision: plan?.updated_at,
    };
  });
}

export type CollegePlanRow = ReturnType<typeof buildCollegePlan>[number];

export function sortCollegePlan(rows: CollegePlanRow[], sort: string) {
  const alpha = new Intl.Collator("en", { sensitivity: "base", numeric: true });
  return [...rows].sort((a, b) => {
    const byName = alpha.compare(a.name, b.name) || a.id.localeCompare(b.id);
    if (sort === "interest") return (b.interest ?? 0) - (a.interest ?? 0) || byName;
    if (sort === "name") return byName;
    const left = sort === "round" ? a.round : a.application?.deadline?.date;
    const right = sort === "round" ? b.round : b.application?.deadline?.date;
    if (!left || !right) return left ? -1 : right ? 1 : byName;
    return alpha.compare(left, right) || byName;
  });
}

/**
 * The list as a whole, for the summary cards above it: how far applications
 * and writing have come, and the deadline to act on next. An overdue open
 * deadline is "next" until the application is submitted, so it stays in
 * front of the student.
 */
export function summarizeCollegePlan(rows: CollegePlanRow[]) {
  const withApplication = rows.filter((row) => row.application);
  const dated = withApplication
    .filter((row) => row.application?.deadline)
    .sort((a, b) =>
      a.application!.deadline!.date.localeCompare(b.application!.deadline!.date) || a.name.localeCompare(b.name));
  const next = dated[0];
  return {
    total: rows.length,
    applications: withApplication.length,
    submitted: withApplication.filter((row) => !row.application!.open).length,
    writing: rows.reduce(
      (sum, row) => ({ ready: sum.ready + (row.writing?.ready ?? 0), total: sum.total + (row.writing?.total ?? 0) }),
      { ready: 0, total: 0 },
    ),
    nextDeadline: next ? { name: next.name, href: next.application!.href, ...next.application!.deadline! } : null,
  };
}

export type CollegePlanSummary = ReturnType<typeof summarizeCollegePlan>;
