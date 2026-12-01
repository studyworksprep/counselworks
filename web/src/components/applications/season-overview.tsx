"use client";

import { cn } from "@/lib/utils";
import { TONE_FILL } from "@/components/ui/tones";
import { Icon, type IconName } from "@/components/ui/icon";
import {
  DUE_SOON_DAYS,
  deadlineStatus,
  relativeDeadline,
  type SeasonApplication,
  type SeasonSummary,
} from "@/lib/applications/season";

const SEGMENTS = [
  { key: "toSubmit", label: "still to submit", fill: TONE_FILL.neutral },
  { key: "awaiting", label: "awaiting a decision", fill: TONE_FILL.active },
  { key: "decided", label: "decided", fill: TONE_FILL.done },
] as const;

const TILE_TONES = {
  problem: {
    idle: "border-danger-200 bg-danger-50 hover:border-danger-300",
    active: "border-danger-500 bg-danger-50 ring-2 ring-danger-200",
    title: "text-danger-800",
    detail: "text-danger-900",
  },
  attention: {
    idle: "border-warning-200 bg-warning-50 hover:border-warning-300",
    active: "border-warning-500 bg-warning-50 ring-2 ring-warning-200",
    title: "text-warning-800",
    detail: "text-warning-900",
  },
} as const;

function AttentionTile({
  tone,
  icon,
  label,
  apps,
  detail,
  emptyLabel,
  active,
  onToggle,
}: {
  tone: keyof typeof TILE_TONES;
  icon: IconName;
  label: string;
  apps: SeasonApplication[];
  detail: (app: SeasonApplication) => string;
  emptyLabel: string;
  active: boolean;
  onToggle: () => void;
}) {
  const colors = TILE_TONES[tone];
  const empty = apps.length === 0;
  const shown = apps.slice(0, 2).map(detail).join(" · ");
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={empty && !active}
      onClick={onToggle}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-xl border px-4 py-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-default",
        empty && !active ? "border-gray-200 bg-white" : active ? colors.active : colors.idle
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span
          className={cn(
            "flex items-center gap-2 text-[13px] font-semibold leading-[18px]",
            empty ? "text-gray-700" : colors.title
          )}
        >
          <Icon name={icon} className="h-4 w-4" />
          {label}
        </span>
        <span
          className={cn(
            "text-[22px] font-bold leading-7 tabular-nums",
            empty ? "text-gray-500" : colors.title
          )}
        >
          {apps.length}
        </span>
      </span>
      <span className={cn("line-clamp-2 text-xs leading-4", empty ? "text-gray-600" : colors.detail)}>
        {empty ? emptyLabel : shown}
        {apps.length > 2 && ` · ${apps.length - 2} more`}
      </span>
    </button>
  );
}

/**
 * The season at a glance (design refresh, season board): how many
 * applications are in play and how far along they are, beside the two
 * things that need attention now. The tiles toggle the deadline filter.
 * Counts cover every application within the search/student/round filters,
 * whatever the stage and deadline filters show below.
 */
export function SeasonOverview({
  summary,
  today,
  showStudents,
  due,
  onDueChange,
}: {
  summary: SeasonSummary;
  today: string;
  /** Off inside a single student's workspace. */
  showStudents: boolean;
  due: string | null;
  onDueChange: (due: string) => void;
}) {
  const total = summary.toSubmit + summary.awaiting + summary.decided;
  const parts = SEGMENTS.map((s) => ({ ...s, count: summary[s.key] })).filter((s) => s.count > 0);
  return (
    <section
      aria-label="Season overview"
      className="flex flex-wrap items-stretch gap-x-6 gap-y-5 rounded-2xl border border-gray-200 bg-white px-5 py-5 shadow-sm sm:px-6"
    >
      <div className="flex min-w-0 flex-[2_1_22rem] flex-col justify-center gap-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="text-3xl font-bold tabular-nums tracking-tight text-gray-900">
              {summary.active}
            </span>
            <span className="text-gray-600">
              active application{summary.active === 1 ? "" : "s"}
              {showStudents &&
                summary.students > 0 &&
                ` across ${summary.students} student${summary.students === 1 ? "" : "s"}`}
            </span>
          </p>
          {summary.withdrawn > 0 && (
            <span className="text-xs text-gray-500">{summary.withdrawn} withdrawn, not counted</span>
          )}
        </div>
        <div
          role="img"
          aria-label={
            total > 0
              ? `Season progress: ${SEGMENTS.map((s) => `${summary[s.key]} ${s.label}`).join(", ")}`
              : "No active applications"
          }
          className="flex h-2.5 gap-[3px] overflow-hidden rounded-full"
        >
          {total === 0 ? (
            <span className="flex-1 bg-gray-100" />
          ) : (
            parts.map((part) => (
              <span key={part.key} className={part.fill} style={{ flex: `${part.count} 1 0` }} />
            ))
          )}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] leading-[18px] text-gray-600">
          {SEGMENTS.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", s.fill)} />
              <strong className="font-semibold text-gray-900 tabular-nums">{summary[s.key]}</strong>
              {s.label}
            </li>
          ))}
        </ul>
      </div>

      <span aria-hidden="true" className="hidden w-px self-stretch bg-gray-200 lg:block" />

      <div className="grid min-w-0 flex-[1_1_24rem] grid-cols-[repeat(auto-fit,minmax(min(12rem,100%),1fr))] gap-3">
        <AttentionTile
          tone="problem"
          icon="warning"
          label="Past deadline"
          apps={summary.pastDeadline}
          detail={(a) => `${a.college_name} · ${a.student_name}`}
          emptyLabel="Nothing open past its deadline"
          active={due === "overdue"}
          onToggle={() => onDueChange(due === "overdue" ? "" : "overdue")}
        />
        <AttentionTile
          tone="attention"
          icon="due"
          label={`Due within ${DUE_SOON_DAYS} days`}
          apps={summary.dueSoon}
          detail={(a) => {
            const status = deadlineStatus(a.deadline_at, today);
            return status ? `${a.college_name} ${relativeDeadline(status)}` : a.college_name;
          }}
          emptyLabel={`No open deadlines in the next ${DUE_SOON_DAYS} days`}
          active={due === "soon"}
          onToggle={() => onDueChange(due === "soon" ? "" : "soon")}
        />
      </div>
    </section>
  );
}
