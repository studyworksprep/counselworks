"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { StatusChip } from "@/components/ui/status-chip";
import { updateTaskStatus } from "@/lib/actions/tasks";
import { collapses } from "@/lib/applications/season";
import { taskPath } from "@/lib/constants/task-links";
import {
  TASK_STATUS_LABELS,
  TASK_STATUS_TONES,
  taskOwnerRoleLabel,
  taskPriorityLabel,
} from "@/lib/constants/tasks";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import {
  TASK_SOON_DAYS,
  type PortalTask,
  type PortalTaskBoardData,
  type TaskDueGroup,
} from "@/lib/tasks/portal-board";
import { cn, formatCalendarDate } from "@/lib/utils";

type Surface = "student" | "family";

const GROUPS: { value: TaskDueGroup; label: string }[] = [
  { value: "overdue", label: "Overdue" },
  { value: "soon", label: `Next ${TASK_SOON_DAYS} days` },
  { value: "later", label: "Later" },
  { value: "undated", label: "No due date" },
];

/** Finished tasks listed before "Show all". */
const DONE_ROWS = 5;

/** The round check that finishes a task in place, where the task allows it. */
function CompleteToggle({ taskId }: { taskId: string }) {
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();
  const [error, setError] = useState<string | null>(null);

  function complete() {
    startTransition(async () => {
      const result = await updateTaskStatus(taskId, "completed");
      // Repaint via useWriteRefresh: the action's own revalidation payload
      // is intermittently discarded client-side (PR #17).
      setError(result.error ?? null);
      if (!result.error) commitWrite();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={complete}
        disabled={isPending}
        aria-label="Mark complete"
        title="Mark complete"
        className="group/check -m-2 shrink-0 rounded-full p-2 disabled:opacity-50"
      >
        <span
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-full border-2 border-gray-500 text-transparent transition-colors group-hover/check:border-success-600 group-hover/check:bg-success-50 group-hover/check:text-success-700",
            isPending && "animate-pulse border-success-600"
          )}
        >
          <Icon name="check" className="h-3.5 w-3.5" />
        </span>
      </button>
      {error && (
        <p role="alert" className="order-last basis-full text-xs text-danger-700">
          {error}
        </p>
      )}
    </>
  );
}

const DUE_TILE: Partial<Record<TaskDueGroup, string>> = { overdue: "danger", soon: "warning" };

function DateTile({ day, group }: { day: string; group: TaskDueGroup }) {
  return (
    <span className="date-tile" data-tone={DUE_TILE[group]} aria-hidden="true">
      <span>{formatCalendarDate(day, "MMM")}</span>
      <span>{formatCalendarDate(day, "d")}</span>
    </span>
  );
}

function TaskTitle({ task, surface }: { task: PortalTask; surface: Surface }) {
  return (
    <Link
      href={taskPath(task.id, surface)}
      className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere] hover:text-primary-700 hover:underline"
    >
      {task.title}
    </Link>
  );
}

/** One open task that is the viewer's own to do. */
function MyTaskRow({ task, surface, showStudent }: { task: PortalTask; surface: Surface; showStudent: boolean }) {
  const overdue = task.group === "overdue";
  const important = task.priority === "high" || task.priority === "urgent";
  return (
    <li className={cn("list-row justify-start", overdue && "border-danger-200 bg-danger-50/50")}>
      {task.canComplete ? (
        <CompleteToggle taskId={task.id} />
      ) : (
        // Finished from the task page (linked work, review or a prerequisite).
        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500">
          <Icon name={task.blocked || task.status === "submitted" ? "due" : "edit"} className="h-4 w-4" />
        </span>
      )}
      {task.day && <DateTile day={task.day} group={task.group} />}
      <div className="min-w-0 flex-1 basis-40">
        <p>
          <TaskTitle task={task} surface={surface} />
        </p>
        <p className="meta mt-0.5">
          {showStudent && task.studentName && <span className="font-medium">For {task.studentName} · </span>}
          {task.day ? (
            <>
              Due {formatCalendarDate(task.day)} ·{" "}
              <span className={cn(overdue && "font-semibold text-danger-700")}>{task.timing}</span>
            </>
          ) : (
            "No due date"
          )}
        </p>
        {task.description && <p className="mt-1 line-clamp-2 text-xs text-gray-600">{task.description}</p>}
        {(important || task.status !== "pending" || task.blocked) && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {important && <StatusChip tone="attention">{taskPriorityLabel(task.priority)} priority</StatusChip>}
            {task.status !== "pending" && (
              <StatusChip tone={TASK_STATUS_TONES[task.status] ?? "neutral"}>{TASK_STATUS_LABELS[task.status]}</StatusChip>
            )}
            {task.blocked && <StatusChip tone="muted" icon="lock">Waiting on prerequisite</StatusChip>}
          </div>
        )}
      </div>
      {!task.canComplete && (
        <LinkButton size="sm" variant="outline" trailingIcon="next" href={taskPath(task.id, surface)} className={cn("sm:ml-0", task.day ? "ml-25" : "ml-10")}>
          Open task
        </LinkButton>
      )}
    </li>
  );
}

/** Shared work someone else is doing: who has it, and by when. */
function WaitingRow({ task, surface, showStudent }: { task: PortalTask; surface: Surface; showStudent: boolean }) {
  // A parent knows their child by name, not as "Student".
  const owner =
    surface === "family" && task.ownerRole === "student" && task.studentName
      ? task.studentName
      : taskOwnerRoleLabel(task.ownerRole);
  return (
    <li className="list-row block">
      <TaskTitle task={task} surface={surface} />
      <p className="meta mt-0.5">
        {owner} · {TASK_STATUS_LABELS[task.status]}
        {task.blocked && " · Waiting on prerequisite"}
      </p>
      <p className="meta">
        {showStudent && task.studentName && task.studentName !== owner && `For ${task.studentName} · `}
        {task.day ? `Due ${formatCalendarDate(task.day)}` : "No due date"}
        {task.group === "overdue" && <span className="font-semibold text-danger-700"> · {task.timing}</span>}
      </p>
    </li>
  );
}

/**
 * The student and family task pages. The viewer's own work leads, grouped by
 * when it is due; shared work waiting on someone else and finished work sit
 * beside it. A parent with several children can narrow the whole page to one.
 */
export function PortalTaskBoard({
  data,
  surface,
  addForm,
}: {
  data: PortalTaskBoardData;
  surface: Surface;
  /** The student's "Add a personal task" form. */
  addForm?: React.ReactNode;
}) {
  const [child, setChild] = useState("all");
  const [showAllDone, setShowAllDone] = useState(false);

  const children = new Map<string, string>();
  for (const task of [...data.mine, ...data.waiting, ...data.completed]) {
    if (task.studentId && task.studentName) children.set(task.studentId, task.studentName);
  }
  const several = surface === "family" && children.size > 1;
  // Finishing a child's last visible task can remove their filter button.
  const selected = several && children.has(child) ? child : "all";
  const shown = (tasks: PortalTask[]) =>
    selected === "all" ? tasks : tasks.filter((task) => task.studentId === selected);
  const mine = shown(data.mine);
  const waiting = shown(data.waiting);
  const completed = shown(data.completed);
  const showStudent = several && selected === "all";

  const count = (group: TaskDueGroup) => mine.filter((task) => task.group === group).length;
  const overdue = count("overdue");
  const soon = count("soon");
  const next = mine.find((task) => task.group === "soon");
  const capped = collapses(completed.length, DONE_ROWS) && !showAllDone;

  return (
    <div className="space-y-6">
      {several && (
        <div role="group" aria-label="Show tasks for" className="pill-tabs">
          {[["all", "All children"] as const, ...children].map(([id, name]) => (
            <button key={id} type="button" className="pill-tab" aria-pressed={selected === id} onClick={() => setChild(id)}>
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard title="My open work" value={mine.length} icon="tasks" tone="indigo"
          subtitle={mine.length ? "Assigned to you" : "You're all caught up"} />
        <StatCard title="Overdue" value={overdue} icon="warning" tone={overdue ? "rose" : "slate"}
          subtitle={overdue ? "Start with these" : "Nothing overdue"} />
        <StatCard title="Due soon" value={soon} icon="due" tone={soon ? "amber" : "slate"}
          subtitle={next?.day ? `Next: ${formatCalendarDate(next.day, "MMM d")}` : `Nothing in the next ${TASK_SOON_DAYS} days`} />
        <StatCard title="Done" value={completed.length} icon="approve" tone="emerald"
          subtitle={completed.length === 1 ? "Finished task" : "Finished tasks"} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <SectionCard title="My work" icon="tasks" headingId="my-work" className="min-w-0 xl:col-span-2">
          {addForm && <div className="inset mb-5">{addForm}</div>}
          {mine.length === 0 ? (
            <EmptyState
              icon={<Icon name="check" className="h-6 w-6" />}
              title="You're all caught up"
              description={
                waiting.length
                  ? "Nothing is waiting on you right now. You can follow shared work in Waiting on others."
                  : "New tasks from your counselor will appear here."
              }
            />
          ) : (
            <div className="space-y-5">
              {GROUPS.map(({ value, label }) => {
                const tasks = mine.filter((task) => task.group === value);
                if (!tasks.length) return null;
                return (
                  <section key={value} aria-labelledby={`my-work-${value}`}>
                    <h3 id={`my-work-${value}`} className={cn("eyebrow mb-2", value === "overdue" && "text-danger-700")}>
                      {label} <span className="tabular-nums">({tasks.length})</span>
                    </h3>
                    <ul className="row-list">
                      {tasks.map((task) => (
                        <MyTaskRow key={task.id} task={task} surface={surface} showStudent={showStudent} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </SectionCard>

        <div className="min-w-0 space-y-6">
          <SectionCard title="Waiting on others" icon="due" tone="slate" headingId="waiting-on-others">
            {waiting.length === 0 ? (
              <SectionEmpty>No shared work is waiting on anyone else.</SectionEmpty>
            ) : (
              <ul className="row-list">
                {waiting.map((task) => (
                  <WaitingRow key={task.id} task={task} surface={surface} showStudent={showStudent} />
                ))}
              </ul>
            )}
          </SectionCard>

          {completed.length > 0 && (
            <SectionCard title="Completed" icon="approve" tone="emerald" headingId="completed-tasks">
              <ul className="row-list">
                {(capped ? completed.slice(0, DONE_ROWS) : completed).map((task) => (
                  <li key={task.id} className="list-row flex-nowrap justify-start gap-x-3" data-done="true">
                    <Icon name="check" className="h-4 w-4 text-success-700" />
                    <span className="min-w-0 flex-1">
                      <Link
                        href={taskPath(task.id, surface)}
                        className="text-sm text-gray-700 [overflow-wrap:anywhere] hover:text-primary-700 hover:underline"
                      >
                        {task.title}
                      </Link>
                      {showStudent && task.studentName && <span className="meta block">For {task.studentName}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {capped && (
                <Button className="mt-3" size="sm" variant="outline" onClick={() => setShowAllDone(true)}>
                  Show all {completed.length}
                </Button>
              )}
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}
