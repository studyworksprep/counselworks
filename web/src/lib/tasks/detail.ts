import { TASK_STATUS_LABELS, TASK_STATUS_TONES } from "../constants/tasks";
import type { StatusTone } from "../constants/tones";

/**
 * What the single-task page says and offers, for staff, students and parents
 * (components/tasks/task-detail-view.tsx). Pure functions over what
 * getTaskDetail already allowed the viewer to see; the server actions check
 * every write again.
 */

export interface TaskState {
  status: string;
  completion_mode: string;
  dependency_blocked: boolean | null;
  needs_attention: boolean | null;
  owner_pending: boolean | null;
}

export interface TaskViewer {
  isStaff: boolean;
  isMine: boolean;
  canComplete: boolean;
  canReview: boolean;
  canRetry: boolean;
  ownerName: string;
  reviewerName: string;
}

export interface TaskActions {
  complete: boolean;
  submit: boolean;
  review: boolean;
  reopen: boolean;
  retry: boolean;
}

export function taskActions(task: TaskState, viewer: TaskViewer): TaskActions {
  const canAct = viewer.isMine || viewer.isStaff;
  const held = !!task.dependency_blocked || !!task.needs_attention;
  return {
    complete: viewer.canComplete && !["completed", "submitted"].includes(task.status),
    submit: canAct && !held && task.completion_mode !== "simple" &&
      ["pending", "in_progress", "changes_requested"].includes(task.status),
    review: viewer.canReview && !held && task.status === "submitted",
    reopen: canAct && (task.status === "completed" || !!task.needs_attention),
    retry: viewer.canRetry,
  };
}

/** The headline: where the task stands, and whose move it is. */
export function taskHeadline(
  task: TaskState,
  viewer: TaskViewer,
  overdue: boolean
): { tone: StatusTone; title: string; detail: string } {
  const title = TASK_STATUS_LABELS[task.status] ?? task.status;
  const tone = TASK_STATUS_TONES[task.status] ?? "neutral";
  if (task.owner_pending) return {
    tone: "attention", title,
    detail: "Awaiting owner resolution. This task is not published.",
  };
  if (task.needs_attention) return {
    tone: "attention", title,
    detail: viewer.isStaff
      ? "A prerequisite was reopened. Check this work, then reopen it."
      : "A prerequisite was reopened. Your counselor must check and reopen this affected work.",
  };
  if (task.status === "completed") return { tone, title, detail: "Nothing more to do on this task." };
  if (task.status === "cancelled") return { tone, title, detail: "This task is no longer needed." };
  if (task.dependency_blocked) return {
    tone: "muted", title, detail: "Waiting for a prerequisite. Your saved work is preserved.",
  };
  if (task.status === "submitted") return {
    tone, title,
    detail: viewer.canReview ? "Ready for your review." : `Waiting on ${viewer.reviewerName}.`,
  };
  const detail = viewer.isMine
    ? viewer.canComplete ? "This one is yours. Mark it complete when it's done."
      : task.status === "changes_requested" ? "Make the changes, then submit it again."
      : "Complete the work, then submit it here."
    : `Waiting on ${viewer.ownerName}. You can follow progress here.`;
  return { tone: overdue ? "problem" : tone, title, detail };
}
