"use client";
import {
  WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_TONES,
  WORKFLOW_STEP_STATUS_LABELS,
  WORKFLOW_STEP_STATUS_TONES,
} from "@/lib/constants/tasks";
import { EditPlanStep, PreservePlanSettings } from "@/components/workflows/edit-plan-step";

import Link from "next/link";
import { taskPath } from "@/lib/constants/task-links";
import { useTransition, useState } from "react";
import { useRouter } from "next/navigation";
import { SectionEmpty } from "@/components/cards/section-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import { formatCalendarDate } from "@/lib/utils";
import { setStudentWorkflowStepStatus, retryWorkflowTasks } from "@/lib/actions/workflows";
import type { WorkflowProgress } from "@/lib/db/queries";

/**
 * Staff-side workflow list with direct step controls (fix plan 6.2):
 * complete/skip a step without hunting for its linked task. Task sync and
 * dependency activation run server-side in setStudentWorkflowStepStatus.
 */
export function StaffWorkflowList({
  workflows,
  canRecover,
}: {
  workflows: WorkflowProgress[];
  canRecover: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (workflows.length === 0) {
    return (
      <SectionEmpty>No workflows yet. Apply a template from the Workflows page.</SectionEmpty>
    );
  }

  function act(stepId: string, status: "completed" | "skipped") {
    startTransition(async () => {
      const result = await setStudentWorkflowStepStatus(stepId, status);
      setError(result.error ?? null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {error && <Alert>{error}</Alert>}
      {workflows.map((wf) => {
        const pct = wf.total_steps > 0 ? Math.round((wf.completed_steps / wf.total_steps) * 100) : 0;
        const live = ["not_started", "in_progress"].includes(wf.status);
        const missingTasks = wf.visible_steps.some(
          (step) => step.missing_task && ["pending", "in_progress"].includes(step.status)
        );
        return (
          <section key={wf.id} id={`plan-${wf.id}`} aria-label={wf.name} className="tile-box scroll-mt-6 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 basis-40">
                <h3 className="subsection-title">{wf.name}</h3>
                {wf.template_name && wf.template_name !== wf.name && <p className="meta">{wf.template_name}</p>}
              </div>
              <StatusChip tone={WORKFLOW_STATUS_TONES[wf.status] ?? "neutral"}>
                {WORKFLOW_STATUS_LABELS[wf.status] ?? "Unknown state"}
              </StatusChip>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="meter flex-1" aria-hidden="true">
                <span className="bg-primary-500" style={{ width: `${pct}%` }} />
              </span>
              <span className="meta tabular-nums">
                {wf.completed_steps} of {wf.total_steps} done
              </span>
            </div>
            {canRecover && live && missingTasks && (
              <Button
                size="sm"
                variant="outline"
                icon="refresh"
                className="mt-3"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await retryWorkflowTasks(wf.id);
                    setError(result.error ?? null);
                    router.refresh();
                  })
                }
              >
                Retry missing tasks
              </Button>
            )}
            {canRecover && wf.visible_steps.some((step) => !step.personalizable) && (
              <div className="mt-3">
                <PreservePlanSettings id={wf.id} />
              </div>
            )}
            <ul className="mt-3 divide-y divide-gray-100">
              {wf.visible_steps.map((step) => {
                const actionable = step.status === "pending" || step.status === "in_progress";
                const finished = step.status === "completed" || step.status === "skipped";
                const editable = step.personalizable && !finished;
                const facts = [
                  step.due_date &&
                    `${finished ? "Was due" : "Due"} ${formatCalendarDate(step.due_date)}${step.estimated ? " (estimated / unverified)" : ""}`,
                  step.assignee_name,
                  step.waiting_reason,
                ].filter(Boolean);
                return (
                  <li key={step.id} className="space-y-2 py-3 last:pb-0">
                    <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                      <div className="min-w-0 flex-1 basis-[12rem]">
                        <p className={finished ? "break-words text-sm text-gray-600" : "break-words text-sm font-semibold text-gray-900"}>
                          {step.task_id ? (
                            <Link href={taskPath(step.task_id, "staff")} className="hover:text-primary-700 hover:underline">
                              {step.title}
                            </Link>
                          ) : (
                            step.title
                          )}
                        </p>
                        {facts.length > 0 && <p className="meta">{facts.join(" · ")}</p>}
                        {!step.assignee_name && actionable && (
                          <Link className="link text-xs" href="/tasks?view=student">
                            Awaiting owner — resolve in Tasks
                          </Link>
                        )}
                      </div>
                      <StatusChip tone={WORKFLOW_STEP_STATUS_TONES[step.status] ?? "neutral"}>
                        {WORKFLOW_STEP_STATUS_LABELS[step.status] ?? "Unknown state"}
                      </StatusChip>
                    </div>
                    {(editable || actionable) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {actionable && (
                          <>
                            <Button size="sm" variant="outline" icon="check" onClick={() => act(step.id, "completed")} disabled={isPending} aria-label={`Complete ${step.title}`}>
                              Complete
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => act(step.id, "skipped")} disabled={isPending} aria-label={`Skip ${step.title}`}>
                              Skip
                            </Button>
                          </>
                        )}
                        {editable && <EditPlanStep id={step.id} />}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
