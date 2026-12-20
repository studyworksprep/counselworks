import { decisionWorkspacePath } from "./decisions";
import { applicationReviewPath } from "./final-review";
import { followThroughPath } from "./follow-through";
import { deadlineAttention } from "./readiness";
import { deadlineStatus, relativeDeadline } from "./season";
import {
  AWAITING_DECISION_STAGE_VALUES, PIPELINE_STAGES, ROUND_FULL_LABELS, STAGE_LABELS, submissionState,
} from "../constants/applications";
import type { TaskSurface } from "../constants/task-links";
import { collegeWorkspacePath } from "../colleges/workspace";
import { humanizeToken } from "../utils";

/**
 * Applications in one list, for the student (My Applications), the family
 * (Applications) and the counselor (a student's Applications). It joins what
 * used to be three pages: the application cards, Application readiness
 * (deadlines, checklist, writing and linked tasks for each college) and the
 * way in to each college workspace. Built only from data the viewer may
 * already see: the readiness projection for their surface and the
 * application rows their own query returned.
 */

type ChecklistItem = { key: string; label: string; done: boolean };

export type OverviewSource = {
  /** Who is looking. Left out, the list is the student's own. */
  surface?: TaskSurface;
  student?: { id: string };
  today: string;
  schools: { id: string; name: string; coverage: string | null }[];
  rows: {
    id: string; schoolId: string | null; title: string; requirement: string;
    essay: { id: string; status: string; applicationId: string | null } | null;
    requirementsChanged: boolean; planningNeedsReview: boolean;
  }[];
  applications: {
    id: string; studentCollegeId: string | null; stage: string; deadline: string | null;
    round: string; collegeName: string; checklist: ChecklistItem[] | null;
  }[];
  tasks: {
    id: string; title: string; status: string; dueOn: string | null; dueAt: string | null;
    applicationId: string | null; entityType: string | null; entityId: string | null;
    schoolId: string | null; ownerRole: string | null; isMine: boolean; ownerPending?: boolean;
  }[];
};

/** The viewer's application rows: what readiness does not carry. */
export type OverviewOutcome = {
  id: string; submitted_at: string | null; decision_result: string | null;
  /** True when submitted_at is a calendar day (staff rows), not an instant. */
  submitted_is_day?: boolean;
};

const ESSAY_DONE = new Set(["approved", "final"]);

export type ApplicationPhase = "review" | "follow" | "decision";
export type ApplicationGroup = "progress" | "submitted" | "decided";

export function buildApplicationOverview(source: OverviewSource, outcomes: OverviewOutcome[]) {
  const { today } = source;
  const surface = source.surface ?? "student";
  const studentId = source.student?.id ?? "";
  const outcome = new Map(outcomes.map((row) => [row.id, row]));
  const schools = new Map(source.schools.map((school) => [school.id, school]));
  const linkedTasks = new Set<string>();

  const rows = source.applications.map((app) => {
    const school = app.studentCollegeId ? schools.get(app.studentCollegeId) ?? null : null;
    const result = outcome.get(app.id);
    const submittedAt = result?.submitted_at ?? null;
    const state = submissionState({ stage: app.stage, submitted_at: submittedAt });
    const open = state === "open";
    const writingRows = source.rows.filter((row) =>
      school ? row.schoolId === school.id : row.essay?.applicationId === app.id);
    const essays = writingRows.filter((row) => row.essay);
    const essayIds = new Set(essays.map((row) => row.essay!.id));
    const tasks = source.tasks.filter((task) =>
      (school && task.schoolId === school.id) ||
      task.applicationId === app.id ||
      (task.entityType === "application" && task.entityId === app.id) ||
      (task.entityType === "essay" && !!task.entityId && essayIds.has(task.entityId)));
    tasks.forEach((task) => linkedTasks.add(task.id));
    const checklist = app.checklist ?? [];
    const done = checklist.filter((item) => item.done).length;
    const status = open ? deadlineStatus(app.deadline, today) : null;
    const stageIndex = PIPELINE_STAGES.findIndex((stage) => stage.value === app.stage);
    const phase: ApplicationPhase | null = state === "confirm" || app.stage === "withdrawn" ? null
      : app.stage === "decision_received" ? "decision"
      : AWAITING_DECISION_STAGE_VALUES.has(app.stage) ? "follow" : "review";
    const group: ApplicationGroup = app.stage === "decision_received" || app.stage === "withdrawn" ? "decided"
      : AWAITING_DECISION_STAGE_VALUES.has(app.stage) ? "submitted" : "progress";
    const verified = school?.coverage === "verified";
    return {
      id: app.id,
      studentId,
      schoolId: school?.id ?? null,
      workspace: school ? collegeWorkspacePath(school.id, studentId, surface) : null,
      name: school?.name ?? app.collegeName,
      round: ROUND_FULL_LABELS[app.round] ?? humanizeToken(app.round),
      stage: app.stage,
      stageLabel: STAGE_LABELS[app.stage] ?? humanizeToken(app.stage),
      stageIndex,
      group,
      phase,
      confirm: state === "confirm",
      submittedAt,
      submittedIsDay: !!result?.submitted_is_day,
      decision: result?.decision_result ?? null,
      deadline: app.deadline ? app.deadline.slice(0, 10) : null,
      deadlineKind: status?.kind ?? null,
      deadlineTiming: status ? relativeDeadline(status) : null,
      // The same two-week window Application readiness used.
      attention: (open ? deadlineAttention(app.deadline, today, app.stage) : null) as "Past due" | "Due soon" | null,
      checklist,
      checklistDone: done,
      // Unlinked applications have no list entry, so their prompts cannot be checked.
      coverage: school ? school.coverage : "unlinked",
      // Parents never see what is still to assign: a private assignment may exist.
      unassigned: verified && surface !== "family"
        ? writingRows.filter((row) => row.requirement === "required" && !row.essay).map((row) => ({ id: row.id, title: row.title }))
        : [],
      essays: essays.map((row) => ({
        id: row.essay!.id, title: row.title, status: row.essay!.status,
        note: row.requirementsChanged ? "Requirements changed" : row.planningNeedsReview ? "Planning needs review" : null,
      })),
      essaysReady: essays.filter((row) => ESSAY_DONE.has(row.essay!.status)).length,
      tasks: tasks.map((task) => ({
        id: task.id, title: task.title, status: task.status, due: task.dueOn ?? task.dueAt,
        dueIsDay: !!task.dueOn, isMine: task.isMine, ownerRole: task.ownerRole, ownerPending: !!task.ownerPending,
      })),
      links: {
        review: applicationReviewPath(app.id, surface),
        follow: followThroughPath(app.id, surface),
        decision: decisionWorkspacePath(app.id, surface),
      },
    };
  });

  const generalEssays = source.rows
    .filter((row) => !row.schoolId && row.essay && !row.essay.applicationId)
    .map((row) => ({ id: row.essay!.id, title: row.title, status: row.essay!.status }));
  const otherTasks = source.tasks
    .filter((task) => !linkedTasks.has(task.id) &&
      (task.applicationId || task.schoolId || ["application", "essay"].includes(task.entityType ?? "")))
    .map((task) => ({ id: task.id, title: task.title, status: task.status, due: task.dueOn ?? task.dueAt, dueIsDay: !!task.dueOn }));

  const upcoming = rows
    .filter((row) => row.group === "progress" && !row.confirm && row.deadline && row.deadline >= today)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0] ?? null;
  return {
    surface,
    studentId,
    rows,
    generalEssays,
    otherTasks,
    summary: {
      total: rows.length,
      submitted: rows.filter((row) => row.submittedAt || row.group !== "progress").length,
      decided: rows.filter((row) => row.stage === "decision_received").length,
      attention: rows.filter((row) => row.attention || row.confirm).length,
      next: upcoming && { name: upcoming.name, date: upcoming.deadline!, timing: upcoming.deadlineTiming },
    },
  };
}

export type ApplicationOverview = ReturnType<typeof buildApplicationOverview>;
export type ApplicationRow = ApplicationOverview["rows"][number];

/** How far along one application is, as one number for sorting. */
function progress(row: ApplicationRow) {
  const total = row.checklist.length + row.essays.length;
  return total ? (row.checklistDone + row.essaysReady) / total : 0;
}

export const APPLICATION_SORTS = [
  { value: "deadline", label: "Deadline" },
  { value: "name", label: "College name" },
  { value: "stage", label: "Stage" },
  { value: "progress", label: "Least complete first" },
] as const;

export function sortApplications(rows: ApplicationRow[], sort: string) {
  const alpha = new Intl.Collator("en", { sensitivity: "base", numeric: true });
  return [...rows].sort((a, b) => {
    const byName = alpha.compare(a.name, b.name) || a.id.localeCompare(b.id);
    if (sort === "name") return byName;
    if (sort === "stage") return (a.stageIndex < 0 ? 99 : a.stageIndex) - (b.stageIndex < 0 ? 99 : b.stageIndex) || byName;
    if (sort === "progress") return progress(a) - progress(b) || byName;
    // Deadline: open work first by date, then everything already handed in.
    const left = a.group === "progress" ? a.deadline ?? "9999" : "9999-" + a.group;
    const right = b.group === "progress" ? b.deadline ?? "9999" : "9999-" + b.group;
    return left.localeCompare(right) || byName;
  });
}
