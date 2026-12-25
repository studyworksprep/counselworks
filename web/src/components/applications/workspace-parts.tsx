"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { followUpOpen, followUpOverdue, type FollowUpTask } from "@/lib/applications/workspace-summary";
import { TASK_STATUS_LABELS, TASK_STATUS_TONES } from "@/lib/constants/tasks";
import { formatCalendarDate, humanizeToken } from "@/lib/utils";

/**
 * Pieces the application detail pages share (final review, follow-through,
 * decision and enrollment), so the three read as one workspace.
 */

/**
 * Feedback after an action. The status region stays mounted so it is announced.
 * These pages are long, so an error scrolls into view if its button was far below.
 */
export function WorkspaceNotices({ notice, error }: { notice: string; error: string }) {
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) alert.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  return (
    <>
      <div role="status">
        {notice && <p className="callout callout-success mt-4">{notice}</p>}
      </div>
      {error && (
        <p ref={alert} role="alert" className="callout callout-danger mt-4 scroll-mt-20">
          {error}
        </p>
      )}
    </>
  );
}

/** A date as a calendar page. The date is also written out beside it. */
export function DateTile({ date, tone }: { date: string; tone?: "warning" | "danger" }) {
  return (
    <span className="date-tile" data-tone={tone} aria-hidden="true">
      <span>{formatCalendarDate(date, "MMM")}</span>
      <span>{formatCalendarDate(date, "d")}</span>
    </span>
  );
}

/** Whether parents can see one item. Only the student can change it. */
export function SharingNote({ shared }: { shared: boolean }) {
  return (
    <p className="meta flex items-center gap-1.5">
      <Icon name={shared ? "families" : "profile"} className="h-4 w-4 shrink-0 text-gray-500" />
      {shared ? "Shared with parents by the student" : "Student and counseling team only"}
    </p>
  );
}

export interface FollowUpInput {
  ownerId: FormDataEntryValue | null;
  dueOn: FormDataEntryValue | null;
  taskId?: string;
  taskRevision?: number;
}

interface FollowUpsProps<Result extends { error?: string }> {
  tasks: FollowUpTask[];
  owners: { id: string; name: string; role: string }[];
  today: string;
  /** What the follow-ups belong to, for the notes under a row. */
  noun: "item" | "step";
  shared: boolean;
  /** The viewer may add or move follow-ups on this record right now. */
  editable: boolean;
  /** Staff can move anyone's follow-up; students only their own. */
  staff: boolean;
  /** The record is settled, so it takes no new follow-up. */
  resolved: boolean;
  /** Changes when the record is saved, to reset an open form. */
  revision: number;
  save: (input: FollowUpInput) => Promise<Result>;
  onSaved: (result: Result) => void;
}

function FollowUpForm<Result extends { error?: string }>({
  task,
  owners: allOwners,
  shared,
  save,
  onSaved,
}: Pick<FollowUpsProps<Result>, "owners" | "shared" | "save" | "onSaved"> & { task?: FollowUpTask }) {
  const id = useId();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const owners = allOwners.filter((o) => o.role !== "parent_guardian" || shared);
  return (
    <details className="inset w-full">
      <summary className="cursor-pointer text-sm font-medium">
        {task ? "Reschedule follow-up" : "Schedule follow-up"}
      </summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setError("");
          start(async () => {
            try {
              const result = await save({
                ownerId: form.get("owner"),
                dueOn: form.get("due"),
                taskId: task?.id,
                taskRevision: task?.revision,
              });
              if (result.error) setError(result.error);
              else onSaved(result);
            } catch {
              setError("Unable to schedule. Try again.");
            }
          });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium" htmlFor={`${id}-owner`}>
            Responsible person
            <select
              className="field mt-1"
              name="owner"
              id={`${id}-owner`}
              aria-label="Responsible person"
              defaultValue={task?.ownerId ?? undefined}
              required
              disabled={pending}
            >
              {task?.ownerId && !owners.some((o) => o.id === task.ownerId) && (
                <option value={task.ownerId} disabled>
                  {task.owner} — choose an eligible owner
                </option>
              )}
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium" htmlFor={`${id}-due`}>
            Follow-up date
            <input
              className="field mt-1"
              name="due"
              id={`${id}-due`}
              defaultValue={task?.dueOn ?? ""}
              type="date"
              required
              disabled={pending}
            />
          </label>
        </div>
        <p className="field-hint">
          Reminders use the responsible person’s notification preferences and
          the firm’s calendar. Parent owners require student-approved sharing.
        </p>
        {error && (
          <p role="alert" className="text-sm text-danger-700">
            {error}
          </p>
        )}
        <Button size="sm" icon={task ? undefined : "add"} type="submit" loading={pending} disabled={!owners.length}>
          {task ? "Save follow-up date and owner" : "Create follow-up"}
        </Button>
      </form>
    </details>
  );
}

/** The follow-up tasks on one tracked item or next step, and the form to add one. */
export function FollowUps<Result extends { error?: string }>({
  tasks,
  owners,
  today,
  noun,
  shared,
  editable,
  staff,
  resolved,
  revision,
  save,
  onSaved,
}: FollowUpsProps<Result>) {
  const canAdd = editable && !resolved && !tasks.some(followUpOpen);
  if (!tasks.length && !canAdd) return null;
  const form = { owners, shared, save, onSaved };
  return (
    <div className="space-y-2 border-t border-gray-100 pt-3">
      {tasks.length > 0 && (
        <>
          <h4 className="eyebrow">Follow-ups</h4>
          <ul className="row-list">
            {tasks.map((task) => {
              const open = followUpOpen(task);
              const overdue = followUpOverdue(task, today);
              return (
                <li key={task.id} className="list-row" data-done={!open}>
                  {open && task.dueOn && <DateTile date={task.dueOn} tone={overdue ? "danger" : "warning"} />}
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-gray-900">
                      {task.owner}
                      <StatusChip tone={TASK_STATUS_TONES[task.status] ?? "neutral"}>
                        {TASK_STATUS_LABELS[task.status] ?? humanizeToken(task.status)}
                      </StatusChip>
                    </p>
                    <p className="meta mt-0.5">
                      {task.dueOn ? `Due ${formatCalendarDate(task.dueOn)}` : "No due date"}
                      {overdue && <span className="font-semibold text-danger-700"> · Overdue</span>}
                    </p>
                    {task.status === "cancelled" && resolved && (
                      <p className="meta mt-0.5">This {noun} is resolved, so reminders have stopped.</p>
                    )}
                    {open && task.parentOwner && !shared && (
                      <p className="meta mt-0.5">
                        Parent access and reminders are paused until the student shares this {noun}.
                      </p>
                    )}
                  </div>
                  <ArrowLink icon="tasks" href={task.href}>
                    Open follow-up
                  </ArrowLink>
                  {editable && open && (staff || owners.some((o) => o.id === task.ownerId)) && (
                    <FollowUpForm key={`${task.id}:${task.revision}:${revision}`} task={task} {...form} />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {canAdd && <FollowUpForm {...form} />}
    </div>
  );
}
