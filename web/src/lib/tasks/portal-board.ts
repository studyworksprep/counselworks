import { differenceInCalendarDays, parseISO } from "date-fns";
import { firmTodayIso } from "./recurrence";

/**
 * The portal task pages (My Tasks for a student, Family Tasks for a parent),
 * drawn by components/tasks/portal-task-board.tsx. Pure functions over rows
 * getStudentTasks / getParentTasks already scoped to the viewer; nothing
 * here widens what they may see.
 */

/** Open work due within this many days is grouped, and counted, as soon. */
export const TASK_SOON_DAYS = 7;

type StudentName = { first_name: string };

export interface PortalTaskSource {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  dependency_blocked: boolean | null;
  due_on: string | null;
  due_at: string | null;
  completed_at: string | null;
  owner_role: string | null;
  isMine: boolean;
  canComplete: boolean;
  /** Parent rows only: whose task it is. */
  student_id?: string | null;
  students?: StudentName | StudentName[] | null;
}

export type TaskDueGroup = "overdue" | "soon" | "later" | "undated";

export interface PortalTask {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  blocked: boolean;
  isMine: boolean;
  canComplete: boolean;
  ownerRole: string | null;
  studentId: string | null;
  studentName: string | null;
  /** Calendar day the work is due (YYYY-MM-DD). */
  day: string | null;
  group: TaskDueGroup;
  /** "in 3 days", "2 days overdue"; null without a due date. */
  timing: string | null;
}

export interface PortalTaskBoardData {
  mine: PortalTask[];
  waiting: PortalTask[];
  /** Most recently finished first. */
  completed: PortalTask[];
}

/** "In 3 days", "2 days overdue". Shared with the plan pages. */
export function timingLabel(days: number, overdue: boolean): string {
  // A timed task (due_at without due_on) can pass earlier the same day.
  if (overdue) return days >= 0 ? "Overdue today" : `${-days} day${days === -1 ? "" : "s"} overdue`;
  if (days <= 0) return "Today";
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}

export interface TaskDue {
  /** Calendar day the work is due (YYYY-MM-DD). */
  day: string | null;
  group: TaskDueGroup;
  timing: string | null;
}

/**
 * When one task is due, for the boards and the task page alike.
 * Date-picker tasks carry a calendar day (`due_on`); recurring and timed work
 * has only the instant `due_at`, whose day is read on the firm's calendar.
 * Overdue compares the instant, the same rule as the dashboard's count.
 */
export function taskDue(
  task: { due_on: string | null; due_at: string | null },
  timezone: string,
  nowMs: number = Date.now()
): TaskDue {
  const dueMs = task.due_at ? Date.parse(task.due_at) : null;
  const day = task.due_on ?? (dueMs != null ? firmTodayIso(dueMs, timezone) : null);
  if (!day) return { day: null, group: "undated", timing: null };
  const days = differenceInCalendarDays(parseISO(day), parseISO(firmTodayIso(nowMs, timezone)));
  const overdue = dueMs != null ? dueMs < nowMs : days < 0;
  return {
    day,
    group: overdue ? "overdue" : days <= TASK_SOON_DAYS ? "soon" : "later",
    timing: timingLabel(days, overdue),
  };
}

export function buildPortalTaskBoard(
  tasks: PortalTaskSource[],
  timezone: string,
  nowMs: number = Date.now()
): PortalTaskBoardData {
  const rows = tasks.map((task) => {
    const student = Array.isArray(task.students) ? task.students[0] : task.students;
    const row: PortalTask = {
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      blocked: !!task.dependency_blocked,
      isMine: task.isMine,
      canComplete: task.canComplete,
      ownerRole: task.owner_role,
      studentId: task.student_id ?? null,
      studentName: student?.first_name ?? null,
      ...taskDue(task, timezone, nowMs),
    };
    return { row, completedAt: task.completed_at ?? "" };
  });
  const open = rows.map(({ row }) => row).filter((row) => !["completed", "cancelled"].includes(row.status));
  return {
    mine: open.filter((row) => row.isMine),
    waiting: open.filter((row) => !row.isMine),
    completed: rows
      .filter(({ row }) => row.status === "completed")
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
      .map(({ row }) => row),
  };
}
