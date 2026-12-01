"use client";

import Link from "next/link";
import { useState } from "react";
import { cn, formatCalendarDate, humanizeToken } from "@/lib/utils";
import { ROUND_FULL_LABELS, STAGE_LABELS } from "@/lib/constants/applications";
import {
  COLLAPSED_ROWS,
  calendarDay,
  collapses,
  deadlineStatus,
  relativeDeadline,
  timelineGroups,
  type DeadlineKind,
  type SeasonApplication,
  type TimelineGroupKind,
} from "@/lib/applications/season";
import { Icon, type IconName } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { StageTrack } from "@/components/structure/stage-track";
import {
  ApplicationActionsMenu,
  DecisionLine,
  InitialsDisc,
  ManageDecisionLink,
  RequirementMeter,
  type MoveHandler,
} from "./season-parts";

/** Date | application | student | stage | requirements | actions. Phones stack. */
const ROW_GRID =
  "grid grid-cols-[3rem_minmax(0,1fr)_2rem] items-center gap-x-4 gap-y-2 lg:grid-cols-[3.5rem_minmax(0,1.6fr)_minmax(0,1fr)_8.5rem_minmax(0,1.3fr)_2rem] lg:gap-x-5";

const GROUP_ICONS: Record<TimelineGroupKind, { icon: IconName; className: string }> = {
  past: { icon: "warning", className: "text-danger-700" },
  week: { icon: "due", className: "text-warning-700" },
  month: { icon: "calendar", className: "text-gray-600" },
  undated: { icon: "calendar", className: "text-gray-500" },
  waiting: { icon: "stageUnderReview", className: "text-primary-700" },
  decided: { icon: "stageDecision", className: "text-success-700" },
};

const TILE_TONES = {
  past: "bg-danger-50 text-danger-800 ring-danger-200",
  urgent: "bg-warning-50 text-warning-800 ring-warning-200",
  plain: "bg-white text-gray-900 ring-gray-200",
} as const;

function tileTone(kind: DeadlineKind | null): keyof typeof TILE_TONES {
  if (kind === "past") return "past";
  if (kind === "today" || kind === "soon") return "urgent";
  return "plain";
}

/** A calendar-page date: the month over the day. */
function DateTile({
  date,
  tone,
  className,
}: {
  date: string | null;
  tone: keyof typeof TILE_TONES;
  className?: string;
}) {
  if (!date) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "flex h-[3.25rem] w-12 items-center justify-center rounded-[10px] border border-dashed border-gray-300 text-sm text-gray-500",
          className
        )}
      >
        —
      </span>
    );
  }
  return (
    <time
      dateTime={date}
      className={cn(
        "flex h-[3.25rem] w-12 flex-col items-center justify-center rounded-[10px] ring-1 ring-inset",
        TILE_TONES[tone],
        className
      )}
    >
      <span className="text-[10px] font-semibold uppercase leading-3 tracking-wider">
        {formatCalendarDate(date, "MMM")}
      </span>
      <span className="text-lg font-bold leading-6 tabular-nums">{formatCalendarDate(date, "d")}</span>
    </time>
  );
}

function TimelineRow({
  app,
  kind,
  today,
  pending,
  onMove,
}: {
  app: SeasonApplication;
  kind: TimelineGroupKind;
  today: string;
  pending: boolean;
  onMove: MoveHandler;
}) {
  const decided = kind === "decided";
  const waiting = kind === "waiting";
  const status = !decided && !waiting ? deadlineStatus(app.deadline_at, today) : null;
  const tileDate = waiting
    ? app.submitted_on
    : decided
      ? calendarDay(app.decision_at)
      : calendarDay(app.deadline_at);
  const round = ROUND_FULL_LABELS[app.application_type] ?? humanizeToken(app.application_type);

  let when: React.ReactNode;
  if (waiting) {
    when = app.submitted_on
      ? `submitted ${formatCalendarDate(app.submitted_on, "MMM d")}`
      : "submission date not recorded";
  } else if (decided) {
    when = app.decision_at
      ? `decided ${formatCalendarDate(app.decision_at, "MMM d")}`
      : "decision date not recorded";
  } else if (status) {
    when = (
      <span
        className={cn(
          status.kind === "past" && "font-medium text-danger-700",
          (status.kind === "today" || status.kind === "soon") && "font-medium text-warning-800"
        )}
      >
        {relativeDeadline(status)}
      </span>
    );
  } else {
    when = "no deadline set";
  }

  return (
    <li className={cn(ROW_GRID, "px-4 py-3 sm:px-5")}>
      <DateTile
        date={tileDate}
        tone={tileTone(status?.kind ?? null)}
        className="row-span-4 self-start lg:row-span-1 lg:self-center"
      />
      <div className="col-start-2 min-w-0 lg:col-start-auto">
        <Link
          href={`/applications/${app.id}`}
          className="text-sm font-semibold text-gray-900 underline-offset-2 hover:text-primary-700 hover:underline"
        >
          {app.college_name}
        </Link>
        <p className="mt-0.5 text-xs text-gray-600">
          {round} · {when}
        </p>
      </div>
      <p className="col-start-2 flex min-w-0 items-center gap-2 text-sm text-gray-800 lg:col-start-auto">
        <InitialsDisc name={app.student_name} size="md" />
        <span className="truncate">{app.student_name}</span>
      </p>
      <div className="col-start-2 w-full max-w-[12rem] lg:col-start-auto lg:max-w-none">
        <StageTrack stage={app.stage} showLabel={false} />
        <p className="mt-1.5 text-xs text-gray-700">{STAGE_LABELS[app.stage] ?? humanizeToken(app.stage)}</p>
      </div>
      <div className="col-start-2 min-w-0 lg:col-start-auto">
        {decided ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <DecisionLine app={app} showDate={false} />
            <ManageDecisionLink app={app} />
          </div>
        ) : (
          <RequirementMeter app={app} />
        )}
      </div>
      <div className="col-start-3 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto">
        {!decided && <ApplicationActionsMenu app={app} disabled={pending} onMove={onMove} />}
      </div>
    </li>
  );
}

/**
 * The deadline timeline (design refresh): the season in date order — what
 * is past its deadline, due this week, due month by month — then what is
 * waiting on colleges and the decisions, newest first.
 */
export function SeasonTimeline({
  apps,
  today,
  pending,
  onMove,
}: {
  apps: SeasonApplication[];
  today: string;
  pending: boolean;
  onMove: MoveHandler;
}) {
  const groups = timelineGroups(apps, today);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  if (groups.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-gray-300 p-6 text-sm text-gray-600">
        No applications on the timeline match these filters.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div aria-hidden="true" className={cn(ROW_GRID, "hidden px-5 py-2.5 text-xs font-semibold text-gray-600 lg:grid")}>
        <span>Date</span>
        <span>Application</span>
        <span>Student</span>
        <span>Stage</span>
        <span>Requirements</span>
        <span />
      </div>
      {groups.map((group, index) => {
        const collapsible =
          (group.kind === "waiting" || group.kind === "decided") && collapses(group.apps.length);
        const showAll = !collapsible || expanded.has(group.id);
        const rows = showAll ? group.apps : group.apps.slice(0, COLLAPSED_ROWS);
        const headingId = `timeline-${group.id}-heading`;
        const { icon, className } = GROUP_ICONS[group.kind];
        return (
          <section
            key={group.id}
            id={`timeline-${group.id}`}
            aria-labelledby={headingId}
            className={cn("border-gray-200", index > 0 ? "border-t" : "lg:border-t")}
          >
            <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-gray-100 bg-gray-50 px-4 py-2.5 sm:px-5">
              <Icon name={icon} className={cn("h-4 w-4", className)} />
              <h2 id={headingId} className="text-sm font-semibold text-gray-900">
                {group.title}
              </h2>
              <span
                className="rounded-full bg-white px-[7px] text-xs font-semibold leading-[18px] tabular-nums text-gray-800 ring-1 ring-inset ring-gray-300"
                aria-label={`${group.apps.length} ${group.apps.length === 1 ? "application" : "applications"}`}
              >
                {group.apps.length}
              </span>
              {group.description && <p className="text-xs text-gray-600">{group.description}</p>}
            </header>
            <ul className="divide-y divide-gray-100">
              {rows.map((app) => (
                <TimelineRow
                  key={app.id}
                  app={app}
                  kind={group.kind}
                  today={today}
                  pending={pending}
                  onMove={onMove}
                />
              ))}
            </ul>
            {collapsible && (
              <div className="border-t border-gray-100 px-3 py-1.5 sm:px-4">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-primary-700"
                  aria-expanded={showAll}
                  onClick={() =>
                    setExpanded((prev) => {
                      const next = new Set(prev);
                      if (next.has(group.id)) next.delete(group.id);
                      else next.add(group.id);
                      return next;
                    })
                  }
                >
                  {showAll ? "Show fewer" : `Show ${group.apps.length - COLLAPSED_ROWS} more`}
                </Button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
