import { followThroughResolved } from "./follow-through";

/** Task statuses that no longer need anyone's attention. */
const CLOSED_TASKS = ["completed", "cancelled"];

export interface FollowUpTask {
  id: string;
  status: string;
  dueOn: string | null;
  revision: number;
  ownerId: string | null;
  owner: string;
  parentOwner: boolean;
  href: string;
}

export function followUpOpen(task: Pick<FollowUpTask, "status">) {
  return !CLOSED_TASKS.includes(task.status);
}

export function followUpOverdue(task: Pick<FollowUpTask, "status" | "dueOn">, today: string) {
  return followUpOpen(task) && !!task.dueOn && task.dueOn < today;
}

type TrackedItem = {
  kind: string;
  status: string;
  tasks: Pick<FollowUpTask, "status" | "dueOn">[];
};

/**
 * The figures above a follow-through page. Every item lands in exactly one of
 * confirmed, awaiting or toSend, so the three always add up to the total. An
 * item marked "sent" is still awaiting: only the college's receipt confirms it.
 */
export function followThroughSummary(items: TrackedItem[], today: string) {
  let confirmed = 0;
  let toSend = 0;
  for (const item of items) {
    // An active portal is confirmed even though its check-ins can continue.
    if (item.status === "active" || followThroughResolved(item.kind, item.status)) confirmed++;
    else if (item.kind === "material" && item.status !== "sent") toSend++;
  }
  const open = items.flatMap((item) => item.tasks).filter(followUpOpen);
  return {
    total: items.length,
    confirmed,
    toSend,
    awaiting: items.length - confirmed - toSend,
    followUps: open.length,
    overdue: open.filter((task) => followUpOverdue(task, today)).length,
    nextDue: open.flatMap((task) => task.dueOn ?? []).sort()[0] ?? null,
  };
}

type PlannedStep = { current: boolean; status: string; due_on: string | null };

export function nextStepResolved(step: Pick<PlannedStep, "status">) {
  return ["completed", "waived"].includes(step.status);
}

/** Progress through the steps that belong to the current decision. */
export function nextStepSummary(steps: PlannedStep[]) {
  const current = steps.filter((step) => step.current);
  const open = current.filter((step) => !nextStepResolved(step));
  return {
    total: current.length,
    done: current.length - open.length,
    nextDeadline: open.flatMap((step) => step.due_on ?? []).sort()[0] ?? null,
  };
}
