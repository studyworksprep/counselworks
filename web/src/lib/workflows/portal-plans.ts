import { differenceInCalendarDays, parseISO } from "date-fns";
import type { WorkflowProgress, WorkflowStepProgress } from "@/lib/db/queries";
import { TASK_SOON_DAYS, timingLabel, type TaskDueGroup } from "@/lib/tasks/portal-board";

/**
 * The portal Workflows pages (My Workflows for a student, Workflows for a
 * parent), drawn by components/workflows/portal-plan-board.tsx. Pure functions
 * over rows getMyWorkflows / getFamilyWorkflows already scoped to the viewer.
 */

export interface PortalPlan extends WorkflowProgress {
  studentId: string | null;
  studentName: string | null;
}

/** A step shows its linked task's status, so both vocabularies appear here. */
const FINISHED = new Set(["completed", "skipped", "cancelled"]);
const ACTIONABLE = new Set(["pending", "in_progress", "changes_requested"]);

export const isFinishedStep = (step: Pick<WorkflowStepProgress, "status">) => FINISHED.has(step.status);

/** The viewer can act on it now: theirs, not blocked, not with a reviewer. */
export const isMyOpenStep = (step: Pick<WorkflowStepProgress, "status" | "is_mine">) =>
  step.is_mine && ACTIONABLE.has(step.status);

/** When a step is due, against today on the firm's calendar. */
export function stepDue(
  step: Pick<WorkflowStepProgress, "due_date">,
  today: string
): { day: string | null; group: TaskDueGroup; timing: string | null } {
  const day = step.due_date?.slice(0, 10) ?? null;
  if (!day) return { day, group: "undated", timing: null };
  const days = differenceInCalendarDays(parseISO(day), parseISO(today));
  return {
    day,
    group: days < 0 ? "overdue" : days <= TASK_SOON_DAYS ? "soon" : "later",
    timing: timingLabel(days, days < 0),
  };
}

export interface MyPlanStep {
  step: WorkflowStepProgress;
  plan: PortalPlan;
  day: string | null;
  group: TaskDueGroup;
  timing: string | null;
}

/** The viewer's open steps across every running plan, earliest due first. */
export function myOpenSteps(plans: PortalPlan[], today: string): MyPlanStep[] {
  return plans
    .filter((plan) => plan.status !== "paused")
    .flatMap((plan) =>
      plan.visible_steps.filter(isMyOpenStep).map((step) => ({ step, plan, ...stepDue(step, today) }))
    )
    .sort((a, b) => (a.day ?? "9999-12-31").localeCompare(b.day ?? "9999-12-31"));
}
