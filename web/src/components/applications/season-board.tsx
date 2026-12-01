"use client";

import Link from "next/link";
import { Fragment, useId, useState } from "react";
import { cn, humanizeToken } from "@/lib/utils";
import { PIPELINE_STAGES, STAGE_LABELS } from "@/lib/constants/applications";
import {
  COLLAPSED_ROWS,
  collapses,
  decisionGroups,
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
 * The decision lane: grouped by result, newest first, and collapsed past a
 * few cards — decisions pile up all spring and are mostly done with.
 */
function DecisionLaneCards({ apps, today, pending, onMove }: ViewProps) {
  const [showAll, setShowAll] = useState(false);
  const collapsible = collapses(apps.length);
  const limit = collapsible && !showAll ? COLLAPSED_ROWS : apps.length;
  const groups = decisionGroups(apps);
  // Cards before each group, so the limit spans groups in order.
  const offsets = groups.map((_, i) =>
    groups.slice(0, i).reduce((sum, g) => sum + g.apps.length, 0)
  );
  return (
    <>
      {groups.map((group, groupIndex) => {
        const shown = group.apps.slice(0, Math.max(0, limit - offsets[groupIndex]));
        return (
          <Fragment key={group.value}>
            <h3
              className={cn(
                "mx-1 flex justify-between text-[11px] font-semibold uppercase leading-4 tracking-wider text-gray-600",
                groupIndex > 0 ? "mt-1.5" : "mt-0.5"
              )}
            >
              <span>{group.label}</span>
              <span className="tabular-nums">{group.apps.length}</span>
            </h3>
            {shown.map((app) => (
              <SeasonCard key={app.id} app={app} today={today} pending={pending} onMove={onMove} />
            ))}
          </Fragment>
        );
      })}
      {collapsible && (
        <Button
          size="sm"
          variant="ghost"
          className="justify-center text-primary-700"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? "Show fewer" : `Show ${apps.length - COLLAPSED_ROWS} more`}
        </Button>
      )}
    </>
  );
}

/**
 * The season board: the five pipeline steps as lanes. Decisions group by
 * result; withdrawn applications leave the board for the strip below it.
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
            {stage.value === "decision_received" ? (
              <DecisionLaneCards apps={laneApps} today={today} pending={pending} onMove={onMove} />
            ) : (
              laneApps.map((app) => (
                <SeasonCard key={app.id} app={app} today={today} pending={pending} onMove={onMove} />
              ))
            )}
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
