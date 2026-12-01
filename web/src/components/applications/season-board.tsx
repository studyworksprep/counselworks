"use client";

import Link from "next/link";
import { Fragment, useId, useRef, useState } from "react";
import { cn, humanizeToken } from "@/lib/utils";
import { PIPELINE_STAGES, STAGE_LABELS } from "@/lib/constants/applications";
import {
  LANE_CARDS,
  collapses,
  laneGroups,
  limitGroups,
  type LaneGroup,
  type SeasonApplication,
} from "@/lib/applications/season";
import { Board, BoardLane } from "@/components/structure/board";
import { TONE_ICON } from "@/components/ui/tones";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { stageIcon } from "@/components/applications/stage-icons";
import {
  ApplicationActionsMenu,
  ManageDecisionLink,
  RequirementMeter,
  StatusLine,
  StudentLine,
  roundShortLabel,
  type MoveHandler,
} from "./season-parts";

interface ViewProps {
  apps: SeasonApplication[];
  today: string;
  pending: boolean;
  onMove: MoveHandler;
}

/** One application on the board: who and where, the date that matters, what's next. */
export function SeasonCard({
  app,
  today,
  pending,
  onMove,
}: { app: SeasonApplication } & Omit<ViewProps, "apps">) {
  const decided = app.stage === "decision_received";
  return (
    <article className="min-w-0 rounded-xl border border-gray-200 bg-white p-3 shadow-sm transition-shadow hover:border-gray-300 hover:shadow-md">
      <Link
        href={`/applications/${app.id}`}
        className="block text-sm font-semibold leading-5 text-gray-900 [text-wrap:pretty] underline-offset-2 hover:text-primary-700 hover:underline"
      >
        {app.college_name}
      </Link>
      <StudentLine name={app.student_name} round={app.application_type} className="mt-1.5" />
      <div className="mt-2.5">
        <StatusLine app={app} today={today} />
      </div>
      <div className="mt-3 border-t border-gray-100 pt-2.5">
        {decided ? (
          // Only the decision workspace writes this stage (fix plan 7.6), so
          // the card links there instead of offering stage moves.
          <ManageDecisionLink app={app} />
        ) : (
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <RequirementMeter app={app} />
            </div>
            <ApplicationActionsMenu app={app} disabled={pending} onMove={onMove} />
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * A lane's cards under their group headings, collapsed to the first few
 * across the groups in order. The collapsed footer says what each group
 * holds back, so a full lane still reads at a glance ("January 2027 · 80").
 */
function LaneCards({
  groups,
  today,
  pending,
  onMove,
}: { groups: LaneGroup[] } & Omit<ViewProps, "apps">) {
  const [showAll, setShowAll] = useState(false);
  const footerRef = useRef<HTMLDivElement>(null);
  const total = groups.reduce((sum, g) => sum + g.apps.length, 0);
  const collapsible = collapses(total, LANE_CARDS);
  const collapsed = collapsible && !showAll;
  const limited = limitGroups(groups, collapsed ? LANE_CARDS : total);
  const held = limited.filter((g) => g.hidden > 0);
  const hiddenTotal = held.reduce((sum, g) => sum + g.hidden, 0);

  function toggle() {
    setShowAll(!showAll);
    // Collapsing a long lane would leave the reader far below its end.
    if (showAll) {
      requestAnimationFrame(() => footerRef.current?.scrollIntoView({ block: "nearest" }));
    }
  }

  return (
    <>
      {limited.map(
        (group) =>
          group.shown.length > 0 && (
            <Fragment key={group.id}>
              {group.label && (
                <h3 className="mx-1 mt-1.5 flex justify-between gap-2 text-[11px] font-semibold uppercase leading-4 tracking-wider text-gray-600 first:mt-0.5">
                  <span className="truncate">{group.label}</span>
                  <span className="tabular-nums">{group.apps.length}</span>
                </h3>
              )}
              {group.shown.map((app) => (
                <SeasonCard key={app.id} app={app} today={today} pending={pending} onMove={onMove} />
              ))}
            </Fragment>
          )
      )}
      {collapsible && (
        <div
          ref={footerRef}
          className={cn(
            collapsed && "rounded-xl border border-dashed border-gray-300 bg-white px-3 pb-1 pt-2"
          )}
        >
          {collapsed && held.some((g) => g.label) && (
            <>
              <p className="text-[11px] font-semibold uppercase leading-4 tracking-wider text-gray-500">
                Not shown
              </p>
              <ul className="mt-1 space-y-0.5 text-xs leading-5 text-gray-700">
                {held.map((group) => (
                  <li key={group.id} className="flex justify-between gap-2">
                    <span className="truncate">{group.label}</span>
                    <span className="tabular-nums">{group.hidden}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="w-full justify-center text-primary-700"
            aria-expanded={showAll}
            onClick={toggle}
          >
            {showAll ? "Show fewer" : `Show ${hiddenTotal} more`}
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * The season board: the five pipeline steps as lanes, each grouped (open
 * lanes by deadline, decisions by result) and capped so a full caseload
 * stays a couple of screens tall. Withdrawn applications leave the board
 * for the strip below it.
 */
export function SeasonBoard({ apps, today, pending, onMove }: ViewProps) {
  return (
    <Board label="Applications by stage">
      {PIPELINE_STAGES.map((stage, index) => {
        const laneApps = apps.filter((a) => a.stage === stage.value);
        return (
          <BoardLane
            key={stage.value}
            id={stage.value}
            title={stage.label}
            icon={stageIcon(stage.value)}
            tone={stage.tone}
            count={laneApps.length}
            position={`Step ${index + 1} of ${PIPELINE_STAGES.length}`}
            connector={index < PIPELINE_STAGES.length - 1}
            emptyLabel="None at this stage"
            noun={["application", "applications"]}
          >
            <LaneCards
              groups={laneGroups(stage.value, laneApps, today)}
              today={today}
              pending={pending}
              onMove={onMove}
            />
          </BoardLane>
        );
      })}
    </Board>
  );
}

/** A stage filter on the board shows that stage's cards as a grid. */
export function StageGrid({ stage, apps, today, pending, onMove }: ViewProps & { stage: string }) {
  const label = STAGE_LABELS[stage] ?? humanizeToken(stage);
  return (
    <section aria-label={`${label} applications`}>
      {apps.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-300 p-6 text-sm text-gray-600">
          No applications at this stage.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {apps.map((app) => (
            <SeasonCard key={app.id} app={app} today={today} pending={pending} onMove={onMove} />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Withdrawn applications sit apart from the season, under it: a one-line
 * summary that opens into their cards (whose menu can move one back).
 */
export function WithdrawnStrip({ apps, today, pending, onMove }: ViewProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (apps.length === 0) return null;
  const preview = apps
    .slice(0, 3)
    .map((a) => `${a.college_name} · ${a.student_name} · ${roundShortLabel(a.application_type)}`)
    .join("; ");
  const more = apps.length - 3;
  return (
    <section
      aria-labelledby={`${listId}-heading`}
      className="rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-full ring-1 ring-inset",
              TONE_ICON.muted
            )}
          >
            <Icon name="stageWithdrawn" className="h-4 w-4" />
          </span>
          <h2 id={`${listId}-heading`} className="text-sm font-semibold text-gray-900">
            {STAGE_LABELS.withdrawn}
          </h2>
          <span
            className="rounded-full bg-white px-[7px] text-xs font-semibold leading-[18px] tabular-nums text-gray-800 ring-1 ring-inset ring-gray-300"
            aria-label={`${apps.length} ${apps.length === 1 ? "application" : "applications"}`}
          >
            {apps.length}
          </span>
        </div>
        <p className="min-w-0 flex-[1_1_16rem] truncate text-sm text-gray-600">
          {preview}
          {more > 0 && ` and ${more} more`}
        </p>
        <Button
          size="sm"
          variant="outline"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Hide" : "Show"}
        </Button>
      </div>
      {open && (
        <div id={listId} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {apps.map((app) => (
            <SeasonCard key={app.id} app={app} today={today} pending={pending} onMove={onMove} />
          ))}
        </div>
      )}
    </section>
  );
}
