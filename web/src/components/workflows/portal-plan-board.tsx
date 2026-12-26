"use client";

import Link from "next/link";
import { useState } from "react";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { PlanSteps, type PlanStepItem } from "@/components/structure/plan-steps";
import { ProgressBar } from "@/components/structure/progress-bar";
import type { StepMarkerState } from "@/components/structure/step-marker";
import { ArrowLink } from "@/components/ui/arrow-link";
import { DateTile } from "@/components/ui/date-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { StatusChip, StatusIcon } from "@/components/ui/status-chip";
import { taskPath } from "@/lib/constants/task-links";
import {
  TASK_STATUS_LABELS,
  TASK_STATUS_TONES,
  WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_TONES,
  WORKFLOW_STEP_STATUS_LABELS,
  WORKFLOW_STEP_STATUS_TONES,
} from "@/lib/constants/tasks";
import type { WorkflowStepProgress } from "@/lib/db/queries";
import { TASK_SOON_DAYS } from "@/lib/tasks/portal-board";
import { cn, formatCalendarDate, humanizeToken } from "@/lib/utils";
import {
  isFinishedStep,
  isMyOpenStep,
  myOpenSteps,
  stepDue,
  type MyPlanStep,
  type PortalPlan,
} from "@/lib/workflows/portal-plans";

type Surface = "student" | "family";

/** Steps listed in "Up next for you"; the rest are in the plans below. */
const NEXT_ROWS = 5;

function markerFor(step: WorkflowStepProgress, overdue: boolean): StepMarkerState {
  if (step.status === "completed") return "done";
  if (step.status === "skipped" || step.status === "cancelled") return "skipped";
  if (step.status === "blocked") return "blocked";
  if (overdue) return "overdue";
  return step.status === "pending" ? "todo" : "active";
}

function toItem(step: WorkflowStepProgress, today: string, surface: Surface): PlanStepItem {
  const finished = isFinishedStep(step);
  const overdue = !finished && step.status !== "blocked" && stepDue(step, today).group === "overdue";
  return {
    id: step.id,
    title: step.title,
    href: step.task_id ? taskPath(step.task_id, surface) : null,
    description: step.description,
    note: step.waiting_reason,
    marker: markerFor(step, overdue),
    status: overdue
      ? { tone: "problem", label: "Overdue" }
      : {
          tone: WORKFLOW_STEP_STATUS_TONES[step.status] ?? TASK_STATUS_TONES[step.status] ?? "neutral",
          label:
            WORKFLOW_STEP_STATUS_LABELS[step.status] ?? TASK_STATUS_LABELS[step.status] ?? humanizeToken(step.status),
        },
    owner: finished ? null : { label: step.is_mine ? "You" : "Waiting on others", you: step.is_mine },
    due: step.due_date
      ? `Due ${formatCalendarDate(step.due_date)}${step.estimated ? " (estimated / unverified)" : ""}`
      : null,
  };
}

function PlanCard({
  plan,
  today,
  surface,
  showStudent,
}: {
  plan: PortalPlan;
  today: string;
  surface: Surface;
  showStudent: boolean;
}) {
  const finished = plan.visible_steps.filter(isFinishedStep);
  const remaining = plan.visible_steps.filter((step) => !isFinishedStep(step));
  const next = remaining.find((step) => isMyOpenStep(step) && step.task_id);
  const items = (steps: WorkflowStepProgress[]) => steps.map((step) => toItem(step, today, surface));

  return (
    <SectionCard
      title={plan.name}
      icon="workflows"
      headingId={`plan-${plan.id}`}
      className="scroll-mt-24"
      action={
        <StatusChip tone={WORKFLOW_STATUS_TONES[plan.status] ?? "neutral"}>
          {WORKFLOW_STATUS_LABELS[plan.status] ?? "Unknown state"}
        </StatusChip>
      }
    >
      <div className="space-y-5">
        {((showStudent && plan.studentName) || plan.due_date) && (
          <p className="meta -mt-2">
            {[
              showStudent && plan.studentName && `For ${plan.studentName}`,
              plan.due_date && `Due ${formatCalendarDate(plan.due_date)}`,
            ].filter(Boolean).join(" · ")}
          </p>
        )}
        <div className="inset grid gap-x-8 gap-y-4 py-4 sm:grid-cols-2">
          {plan.my_total_steps > 0 && (
            <ProgressBar
              label="Your steps"
              value={plan.my_completed_steps}
              max={plan.my_total_steps}
              caption={`${plan.my_completed_steps} of ${plan.my_total_steps} complete`}
              tone={plan.my_completed_steps === plan.my_total_steps ? "done" : "active"}
            />
          )}
          <ProgressBar
            label="Whole plan"
            value={plan.completed_steps}
            max={plan.total_steps}
            caption={`${plan.completed_steps} of ${plan.total_steps} steps`}
            tone={plan.my_total_steps > 0 ? "neutral" : "active"}
          />
        </div>

        {plan.visible_steps.length === 0 && <SectionEmpty>No steps visible.</SectionEmpty>}
        {finished.length > 0 && (
          <details className="inset mb-7">
            <summary className="cursor-pointer text-sm font-medium">
              Finished steps ({finished.length})
            </summary>
            <div className="mt-4">
              <PlanSteps label={`${plan.name}: finished steps`} steps={items(finished)} />
            </div>
          </details>
        )}
        {remaining.length > 0 && (
          <PlanSteps
            label={plan.name}
            steps={items(remaining)}
            next={
              next
                ? {
                    stepId: next.id,
                    overline: "Your next step",
                    actions: (
                      <>
                        <LinkButton icon="tasks" href={taskPath(next.task_id!, surface)} size="sm">
                          Open task
                        </LinkButton>
                        <ArrowLink href={`/${surface}-messages?task=${encodeURIComponent(next.task_id!)}`}>
                          Ask about this task
                        </ArrowLink>
                      </>
                    ),
                  }
                : null
            }
          />
        )}
      </div>
    </SectionCard>
  );
}

function NextRow({ item, surface, showStudent }: { item: MyPlanStep; surface: Surface; showStudent: boolean }) {
  const { step, plan, day, group, timing } = item;
  const body = (
    <>
      {day ? (
        <DateTile date={day} tone={group === "overdue" ? "danger" : group === "soon" ? "warning" : undefined} />
      ) : (
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-gray-100 text-gray-500">
          <Icon name="due" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">{step.title}</span>
        <span className="meta block">
          {showStudent && plan.studentName && `For ${plan.studentName} · `}
          <span className={cn(group === "overdue" && "font-semibold text-danger-700")}>{timing ?? "No due date"}</span>
        </span>
      </span>
    </>
  );
  return (
    <li>
      {step.task_id ? (
        <Link href={taskPath(step.task_id, surface)} className="row-link group flex-nowrap">
          {body}
          <Icon name="next" className="row-arrow" />
        </Link>
      ) : (
        <div className="list-row flex-nowrap justify-start gap-x-3">{body}</div>
      )}
    </li>
  );
}

/**
 * The student and family Workflows pages. Every plan lists its remaining
 * steps in order, with finished ones folded away; the viewer's own steps
 * across all plans are gathered beside them. A parent with several children
 * can narrow the whole page to one.
 */
export function PortalPlanBoard({
  plans,
  surface,
  todayIso,
}: {
  plans: PortalPlan[];
  surface: Surface;
  /** Today on the firm's calendar, for overdue steps. */
  todayIso: string;
}) {
  const [child, setChild] = useState("all");
  const children = new Map(plans.flatMap((p) => (p.studentId && p.studentName ? [[p.studentId, p.studentName]] : [])));
  const several = surface === "family" && children.size > 1;
  const selected = several && children.has(child) ? child : "all";
  const shown = selected === "all" ? plans : plans.filter((plan) => plan.studentId === selected);
  const showStudent = several && selected === "all";

  if (plans.length === 0) {
    return (
      <div className="surface">
        <EmptyState
          icon={<Icon name="workflows" className="h-6 w-6" />}
          title={surface === "family" ? "No plan shared yet" : "No plan yet"}
          description={
            surface === "family"
              ? "No workflows are currently shared with your family."
              : "Your counselor hasn't set up any workflows for you yet."
          }
          actionLabel="Ask your counselor about a plan"
          actionHref={`/${surface}-messages`}
        />
      </div>
    );
  }

  const mine = myOpenSteps(shown, todayIso);
  const overdue = mine.filter((item) => item.group === "overdue").length;
  const soon = mine.filter((item) => item.group === "soon");
  const done = shown.reduce((n, plan) => n + plan.completed_steps, 0);
  const total = shown.reduce((n, plan) => n + plan.total_steps, 0);

  return (
    <div className="space-y-6">
      {several && (
        <div role="group" aria-label="Show plans for" className="pill-tabs">
          {[["all", "All children"] as const, ...children].map(([id, name]) => (
            <button key={id} type="button" className="pill-tab" aria-pressed={selected === id} onClick={() => setChild(id)}>
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard title="Your open steps" value={mine.length} icon="tasks" tone="indigo"
          subtitle={mine.length ? "Ready for you" : "Nothing waiting on you"} />
        <StatCard title="Overdue" value={overdue} icon="warning" tone={overdue ? "rose" : "slate"}
          subtitle={overdue ? "Start with these" : "Nothing overdue"} />
        <StatCard title="Due soon" value={soon.length} icon="due" tone={soon.length ? "amber" : "slate"}
          subtitle={soon[0]?.day ? `Next: ${formatCalendarDate(soon[0].day, "MMM d")}` : `Nothing in the next ${TASK_SOON_DAYS} days`} />
        <StatCard title="Steps done" value={done} icon="approve" tone="emerald"
          subtitle={`Of ${total} in ${shown.length === 1 ? "this plan" : `${shown.length} plans`}`} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        {/* First on a phone, beside the plans on a wide screen. */}
        <div className="min-w-0 space-y-6 xl:order-last">
          <SectionCard title="Up next for you" icon="tasks" headingId="up-next">
            {mine.length === 0 ? (
              <SectionEmpty>Nothing in these plans is waiting on you right now.</SectionEmpty>
            ) : (
              <>
                <ul className="row-list">
                  {mine.slice(0, NEXT_ROWS).map((item) => (
                    <NextRow key={item.step.id} item={item} surface={surface} showStudent={showStudent} />
                  ))}
                </ul>
                {mine.length > NEXT_ROWS && (
                  <p className="meta mt-3">And {mine.length - NEXT_ROWS} more in the plans on this page.</p>
                )}
              </>
            )}
          </SectionCard>
          <p className="callout hidden items-start gap-2 text-xs xl:flex">
            <StatusIcon name="lock" className="mt-0.5" />
            Overall progress can include private staff work. Only work shared with you is shown.
          </p>
        </div>
        <div className="min-w-0 space-y-6 xl:col-span-2">
          {shown.map((plan) => (
            <PlanCard key={plan.id} plan={plan} today={todayIso} surface={surface} showStudent={showStudent} />
          ))}
          <p className="callout flex items-start gap-2 text-xs xl:hidden">
            <StatusIcon name="lock" className="mt-0.5" />
            Overall progress can include private staff work. Only work shared with you is shown.
          </p>
        </div>
      </div>
    </div>
  );
}
