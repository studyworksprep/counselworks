"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Select } from "@/components/ui/select";
import { StatusChip, StatusIcon } from "@/components/ui/status-chip";
import { ProgressBar } from "@/components/structure/progress-bar";
import { StageTrack } from "@/components/structure/stage-track";
import { updateApplicationChecklist, updateMyChecklistItem } from "@/lib/actions/applications";
import {
  APPLICATION_SORTS, sortApplications, type ApplicationGroup, type ApplicationPhase, type ApplicationRow,
} from "@/lib/applications/overview";
import { DECISION_LABELS, DECISION_TONES } from "@/lib/constants/applications";
import { ESSAY_STATUS_LABELS, ESSAY_STATUS_PORTAL_LABELS } from "@/lib/constants/essays";
import { essayPlanningPath } from "@/lib/essays/planning";
import { taskPath, type TaskSurface } from "@/lib/constants/task-links";
import { TASK_STATUS_LABELS, taskOwnerRoleLabel } from "@/lib/constants/tasks";
import { cn, formatCalendarDate, formatDate, humanizeToken } from "@/lib/utils";

const FILTERS: { value: "all" | ApplicationGroup; label: string }[] = [
  { value: "all", label: "All" },
  { value: "progress", label: "In progress" },
  { value: "submitted", label: "Submitted" },
  { value: "decided", label: "Decided" },
];

const PHASES: { key: ApplicationPhase; label: string; icon: "finalReview" | "followThrough" | "decisions" }[] = [
  { key: "review", label: "Final review", icon: "finalReview" },
  { key: "follow", label: "Follow-through", icon: "followThrough" },
  { key: "decision", label: "Decision", icon: "decisions" },
];

const ESSAY_BASE: Record<TaskSurface, string> = { staff: "/essays", student: "/student-essays", family: "/family-essays" };

/** One requirement on the checklist. The student may tick their own items
 * and the counselor any item; stage and submission stay with the counselor.
 * Parents read the list. */
function ChecklistItem({ row, item, surface }: {
  row: ApplicationRow;
  item: ApplicationRow["checklist"][number];
  surface: TaskSurface;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  if (surface === "family") {
    return (
      <li className="flex items-start gap-2 text-sm">
        <StatusIcon name={item.done ? "check" : "circle"} className={cn("mt-0.5 h-4 w-4 shrink-0", item.done ? "text-success-700" : "text-gray-500")} />
        <span className={item.done ? "text-gray-600" : "font-medium text-ink-900"}>
          {item.label}<span className="sr-only">{item.done ? " (done)" : " (not done)"}</span>
        </span>
      </li>
    );
  }
  return (
    <li>
      <label className="check-row items-start">
        <input type="checkbox" className="mt-0.5" checked={item.done} disabled={pending}
          aria-label={`${item.label} for ${row.name}`}
          onChange={(event) => {
            const done = event.target.checked;
            setError("");
            start(async () => {
              const result = surface === "staff"
                ? await updateApplicationChecklist(row.id, row.checklist.map((other) => other.key === item.key ? { ...other, done } : other))
                : await updateMyChecklistItem(row.id, item.key, done);
              if ("error" in result && result.error) setError(result.error);
              else router.refresh();
            });
          }} />
        <span className={item.done ? "text-gray-600 line-through decoration-gray-300" : "font-medium text-ink-900"}>{item.label}</span>
      </label>
      {error && <p role="alert" className="ml-6 text-xs text-danger-700">{error}</p>}
    </li>
  );
}

function Meter({ label, value, max, empty }: { label: string; value: number; max: number; empty: string }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow xl:sr-only">{label}</p>
      {max ? (
        <div className="flex items-center gap-2">
          <ProgressBar className="w-16 min-w-0 shrink sm:w-20" label={label} value={value} max={max} caption={false}
            tone={value === max ? "done" : "active"} size="sm" />
          <span className="whitespace-nowrap text-sm font-medium tabular-nums text-ink-900">{value} of {max}</span>
        </div>
      ) : <p className="text-sm text-gray-600">{empty}</p>}
    </div>
  );
}

function Details({ row, surface }: { row: ApplicationRow; surface: TaskSurface }) {
  const family = surface === "family";
  const staff = surface === "staff";
  const essayLabels = staff ? ESSAY_STATUS_LABELS : ESSAY_STATUS_PORTAL_LABELS;
  return (
    <div className="space-y-4 border-t border-gray-100 bg-canvas/60 px-4 py-4 sm:px-5">
      {(row.coverage == null || row.coverage === "needs_review") && (
        <p className="callout callout-warning">{staff ? "Requirements need verification before prompts can be assigned automatically." : "Requirements need verification. Check the official application with your counselor."}</p>
      )}
      {row.coverage === "unlinked" && (
        <p className="callout callout-warning">This application is not linked to a college on {staff ? "the student's" : family ? "the" : "your"} list, so its writing requirements need review.</p>
      )}
      {row.coverage === "no_supplement" && (
        <p className="meta">No general supplement is listed. Program-specific responses may still apply.</p>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <div>
          <h4 className="eyebrow">Checklist</h4>
          {row.checklist.length ? (
            <ul className="mt-2 space-y-2">
              {row.checklist.map((item) => (
                <ChecklistItem key={item.key} row={row} item={item} surface={surface} />
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-gray-600">Checklist not yet recorded.</p>}
        </div>
        <div>
          <h4 className="eyebrow">{family ? "Shared essays" : "Writing"}</h4>
          {row.unassigned.length > 0 && (
            <div className="mt-2">
              <p className="text-sm font-semibold text-ink-900">Required responses to assign ({row.unassigned.length})</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">
                {row.unassigned.map((item) => <li key={item.id}>{item.title}</li>)}
              </ul>
            </div>
          )}
          {row.essays.length ? (
            <ul className="mt-2 space-y-2 text-sm">
              {row.essays.map((essay) => (
                <li key={essay.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <Link prefetch={false} className="link" href={`${ESSAY_BASE[surface]}/${essay.id}`}>{essay.title}</Link>
                  <span className="meta">
                    {essayLabels[essay.status] ?? humanizeToken(essay.status)}{essay.note && ` · ${essay.note}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-gray-600">{family ? "No essays have been shared with you for this college." : "No essays assigned for this college yet."}</p>}
          {row.schoolId && (
            <ArrowLink className="mt-3" icon="essayPlanning" prefetch={false}
              href={`${essayPlanningPath(row.studentId, surface)}?college=${encodeURIComponent(row.schoolId)}`}>Essay planning</ArrowLink>
          )}
        </div>
        <div>
          <h4 className="eyebrow">{family ? "Shared tasks" : "Open tasks"}</h4>
          {row.tasks.length ? (
            <ul className="mt-2 space-y-2 text-sm">
              {row.tasks.map((task) => (
                <li key={task.id}>
                  <Link prefetch={false} className="link" href={taskPath(task.id, surface)}>{task.title}</Link>
                  <p className="meta">
                    {TASK_STATUS_LABELS[task.status] ?? humanizeToken(task.status)} · {task.isMine ? "Assigned to you" : taskOwnerRoleLabel(task.ownerRole)}
                    {task.due && ` · Due ${task.dueIsDay ? formatCalendarDate(task.due) : formatDate(task.due)}`}
                    {task.ownerPending && " · Awaiting owner"}
                  </p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-gray-600">No open tasks linked to this application.</p>}
        </div>
      </div>
      <nav aria-label={`${row.name} application views`} className="flex flex-wrap items-center gap-2 border-t border-gray-200 pt-3">
        {staff && (
          <LinkButton size="sm" variant="outline" icon="applications" prefetch={false} href={`/applications/${row.id}`}>
            Open application
          </LinkButton>
        )}
        {row.workspace && (
          <LinkButton size="sm" variant="outline" icon="colleges" prefetch={false} href={row.workspace}>
            College workspace
          </LinkButton>
        )}
        {PHASES.map((phase) => (
          <LinkButton key={phase.key} size="sm" icon={phase.icon} prefetch={false} href={row.links[phase.key]}
            variant={row.phase === phase.key ? "secondary" : "ghost"}
            aria-current={row.phase === phase.key ? "step" : undefined}>
            {phase.label}
          </LinkButton>
        ))}
      </nav>
    </div>
  );
}

function Row({ row, surface, open, onToggle }: { row: ApplicationRow; surface: TaskSurface; open: boolean; onToggle: () => void }) {
  const titleHref = surface === "staff" ? `/applications/${row.id}` : row.workspace;
  const phase = PHASES.find((item) => item.key === row.phase);
  const ready = row.phase === "review" && row.checklist.length > 0 && row.checklistDone === row.checklist.length;
  return (
    <li>
      <section id={`application-${row.id}`} aria-labelledby={`application-title-${row.id}`}
        className={cn("scroll-mt-24", open && "bg-white")}>
        <div className="grid items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_18rem]">
          <div className="min-w-0">
            <h3 id={`application-title-${row.id}`} className="subsection-title [overflow-wrap:anywhere]">
              {titleHref
                ? <Link prefetch={false} href={titleHref} className="text-primary-700 underline decoration-primary-200 underline-offset-4 hover:decoration-current">{row.name}</Link>
                : row.name}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="meta">{row.round}</span>
              {row.decision && (
                <StatusChip tone={DECISION_TONES[row.decision] ?? "neutral"}>{DECISION_LABELS[row.decision] ?? humanizeToken(row.decision)}</StatusChip>
              )}
              {row.confirm && <StatusChip tone="attention">{surface === "staff" ? "Submission to confirm" : surface === "family" ? "Submission being confirmed" : "Confirm submission with your counselor"}</StatusChip>}
              {row.attention && <StatusChip tone={row.attention === "Past due" ? "problem" : "attention"}>{row.attention}</StatusChip>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 xl:contents">
            <div className="min-w-0">
              <p className="eyebrow xl:sr-only">Deadline</p>
              {row.deadline ? (
                <>
                  <time dateTime={row.deadline} className="block text-sm font-semibold tabular-nums text-ink-900">{formatCalendarDate(row.deadline)}</time>
                  {row.submittedAt
                    ? <span className="meta">Submitted {row.submittedIsDay ? formatCalendarDate(row.submittedAt) : formatDate(row.submittedAt)}</span>
                    : row.deadlineTiming && <span className={cn("meta", row.deadlineKind === "past" && "font-semibold text-danger-700")}>{row.deadlineTiming}</span>}
                </>
              ) : <p className="text-sm text-gray-600">Not recorded</p>}
            </div>
            <div className="min-w-0">
              <p className="eyebrow xl:sr-only">Stage</p>
              <StageTrack stage={row.stage} showLabel={false} className="max-w-28" />
              <p className="mt-1 text-xs font-semibold text-ink-900">{row.stageLabel}</p>
            </div>
            <Meter label="Checklist" value={row.checklistDone} max={row.checklist.length} empty="Not set up" />
            <Meter label="Writing" value={row.essaysReady} max={row.essays.length}
              empty={row.unassigned.length ? `${row.unassigned.length} to assign` : "None assigned"} />
          </div>
          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            {phase && (row.phase !== "review" || ready) && (
              <LinkButton size="sm" variant={ready || row.phase !== "review" ? "primary" : "outline"} icon={phase.icon}
                prefetch={false} href={row.links[phase.key]} aria-label={`${phase.label} for ${row.name}`}>
                {phase.label}
              </LinkButton>
            )}
            <button type="button" aria-expanded={open} aria-controls={`application-details-${row.id}`} onClick={onToggle}
              aria-label={`${open ? "Hide" : "Show"} details for ${row.name}`}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-gray-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-ink-800 shadow-sm hover:border-primary-300 hover:bg-primary-50">
              {row.tasks.length > 0 && (
                <span className="rounded-full bg-warning-50 px-1.5 text-xs font-bold text-warning-800" title="Open tasks">{row.tasks.length}</span>
              )}
              Details
              <Icon name="next" className={cn("h-4 w-4 transition-transform", open ? "-rotate-90" : "rotate-90")} />
            </button>
          </div>
        </div>
        <div id={`application-details-${row.id}`} hidden={!open}>{open && <Details row={row} surface={surface} />}</div>
      </section>
    </li>
  );
}

function subscribeToHash(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

function readHashApplication() {
  return /^#application-(.+)$/.exec(window.location.hash)?.[1] ?? null;
}

/**
 * The list view of My Applications: one row per application with its
 * deadline, stage, checklist and writing progress, built for a student with
 * fifteen or more colleges. A row opens in place to show everything that
 * Application readiness used to list on its own page.
 */
export function ApplicationsBoard({ rows, surface = "student", label = "Applications list" }: {
  rows: ApplicationRow[];
  surface?: TaskSurface;
  /** Names the list when a page shows more than one (a family with two students). */
  label?: string;
}) {
  const sortId = useId();
  const [sort, setSort] = useState("deadline");
  const [filter, setFilter] = useState<"all" | ApplicationGroup>("all");
  // Rows the student has toggled. A link such as #application-<id> (from
  // Start application) opens that row to begin with, so a toggle flips it.
  const [toggled, setToggled] = useState<string[]>([]);
  const hashId = useSyncExternalStore(subscribeToHash, readHashApplication, () => null);
  const isOpen = (id: string) => toggled.includes(id) !== (id === hashId);
  const counts = (group: "all" | ApplicationGroup) => group === "all" ? rows.length : rows.filter((row) => row.group === group).length;
  const shown = sortApplications(filter === "all" ? rows : rows.filter((row) => row.group === filter), sort);
  return (
    <section aria-label={label} data-testid="applications-board" className="surface overflow-hidden">
      <h2 className="sr-only">{label}</h2>
      <div className="toolbar flex flex-wrap items-end justify-between gap-3">
        <div role="group" aria-label="Show applications" className="pill-tabs">
          {FILTERS.map((item) => (
            <button key={item.value} type="button" className="pill-tab" aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}>
              {item.label} <span className="tabular-nums opacity-80">{counts(item.value)}</span>
            </button>
          ))}
        </div>
        <div className="w-full sm:w-56">
          <Select label="Sort applications by" id={sortId} options={[...APPLICATION_SORTS]} value={sort}
            onChange={(event) => setSort(event.target.value)} />
        </div>
      </div>
      <div aria-hidden="true" className="hidden xl:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_18rem] gap-x-4 border-b border-gray-200 bg-canvas px-5 py-2 xl:grid">
        {["College", "Deadline", "Stage", "Checklist", "Writing"].map((label) => <span key={label} className="eyebrow">{label}</span>)}
        <span />
      </div>
      {shown.length ? (
        <ul className="divide-y divide-gray-200">
          {shown.map((row) => (
            <Row key={row.id} row={row} surface={surface} open={isOpen(row.id)}
              onToggle={() => setToggled((current) => current.includes(row.id) ? current.filter((id) => id !== row.id) : [...current, row.id])} />
          ))}
        </ul>
      ) : <p className="px-5 py-6 text-sm text-gray-600">No applications in this group.</p>}
      <p className="flex items-start gap-2 border-t border-gray-200 px-5 py-3 text-xs text-gray-600">
        <StatusIcon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {surface === "family"
          ? "This is a partial family view. Essays and tasks appear only when shared with you, and a finished checklist is not confirmation that an application was submitted."
          : surface === "staff"
            ? "A finished checklist or draft is not confirmation that an application was submitted. Record submission on the application."
            : "A finished checklist or draft is not confirmation that an application was submitted. Your counselor records submission."}
      </p>
    </section>
  );
}
