import type { StatusTone } from "../constants/tones";
import { taskDue, type TaskDue } from "./portal-board";

/**
 * The staff Tasks list (app/(dashboard)/tasks): when each task is due, and
 * the order and counts of the rows. Pure functions over rows getTasks
 * already scoped to the viewer.
 */
export interface StaffTaskSource {
  status: string;
  due_on?: string | null;
  due_at: string | null;
  due_timezone?: string | null;
}

const FALLBACK_TIMEZONE = "America/New_York";
const isClosed = (task: { status: string }) => ["completed", "cancelled"].includes(task.status);

/** Due day and timing; closed work keeps its day but is never late or due soon. */
export function staffTaskDue(task: StaffTaskSource, nowMs: number): TaskDue {
  const due = taskDue(
    { due_on: task.due_on ?? null, due_at: task.due_at },
    task.due_timezone || FALLBACK_TIMEZONE,
    nowMs
  );
  return isClosed(task) ? { ...due, group: due.day ? "later" : "undated", timing: null } : due;
}

/** Open work first, in the order the query returned it; finished work after. */
export function orderStaffTasks<T extends StaffTaskSource>(tasks: T[]): T[] {
  return [...tasks.filter((t) => !isClosed(t)), ...tasks.filter(isClosed)];
}

export function summarizeStaffTasks(tasks: StaffTaskSource[], nowMs: number) {
  const open = tasks.filter((t) => !isClosed(t));
  const groups = open.map((t) => staffTaskDue(t, nowMs).group);
  return {
    open: open.length,
    overdue: groups.filter((g) => g === "overdue").length,
    soon: groups.filter((g) => g === "soon").length,
  };
}

export const TASK_PRIORITY_TONES: Record<string, StatusTone> = {
  urgent: "problem",
  high: "attention",
  medium: "active",
  low: "neutral",
};
