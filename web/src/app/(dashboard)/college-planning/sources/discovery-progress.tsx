"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import type { DiscoverySummary, RunStatus } from "@/lib/colleges/discovery/types";
import { DiscoveryControls } from "./discovery-controls";

type Run = DiscoverySummary["recent"][number];

const outcomes: Record<RunStatus, string> = {
  running: "In progress",
  complete: "Complete",
  no_pages: "No usable pages",
  no_facts: "No candidates found",
  failed: "Discovery failed",
};

const triggers: Record<Run["trigger"], string> = {
  manual: "Manual search",
  scheduled: "Scheduled search",
  retry: "Automatic retry",
};

const dates = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: "UTC", timeZoneName: "short",
});

function count(value: number, noun: string) {
  return `${value} ${noun}${value === 1 ? "" : "s"}`;
}

function RunDetails({ run }: { run: Run }) {
  return (
    <li className="space-y-1 py-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="font-semibold text-ink-900">{run.college}</p>
          <p className="meta">
            {triggers[run.trigger]} · <time dateTime={run.startedAt}>{dates.format(new Date(run.startedAt))}</time>
          </p>
        </div>
        <div className="sm:text-right">
          <p>{outcomes[run.status]}</p>
          <p className="meta tabular-nums">{count(run.pages, "page")} · {count(run.candidates, "candidate")}</p>
        </div>
      </div>
      {run.retryOn && (
        <p className="meta">Eligible for retry from <time dateTime={run.retryOn}>{run.retryOn}</time> UTC</p>
      )}
      {run.status !== "running" && (
        <details>
          <summary className="font-medium text-primary-700">Page diagnostics</summary>
          {!run.diagnostics.length ? (
            <p className="meta mt-1">No page details were recorded for this search.</p>
          ) : (
            <ul className="inset mt-2 divide-y divide-gray-200">
              {run.diagnostics.map((page) => (
                <li key={page.url} className="space-y-1 py-2 first:pt-0 last:pb-0">
                  {/^https:\/\/[a-z0-9.-]+\.edu\/[a-z0-9_./%-]*$/i.test(page.url) ? (
                    <a href={page.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary-700 underline">
                      {page.url}<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : <span>{page.url}</span>}
                  <p>{page.status} · {page.extracted} extracted · {page.accepted} validated</p>
                  {page.rejections.length > 0 && (
                    <ul className="list-disc pl-5">
                      {page.rejections.map((reason) => <li key={reason}>{reason}</li>)}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </li>
  );
}

const pageSize = 5;

export function DiscoveryProgress({ discovery, rankings = false, controlsError = false }: {
  discovery: DiscoverySummary;
  rankings?: boolean;
  controlsError?: boolean;
}) {
  const { targetCount, eligibleCount, dailyLimit, attempted, pages, candidates, lastRun, recent, pending, scheduleUtc } = discovery;
  const [shown, setShown] = useState(pageSize);
  const running = recent.filter((run) => run.status === "running");
  const queued = pending.filter((request) => !running.some((run) => run.trigger === "manual" && run.college === request.college));
  const active = queued.length > 0 || running.length > 0;
  const paused = !controlsError && dailyLimit === 0;
  const label = rankings
    ? paused ? "Ranking discovery paused" : "Ranking discovery"
    : paused ? "Discovery paused" : "Source discovery";
  return (
    <Card className="mb-4">
      <details className="px-5 py-3 text-sm text-gray-700 sm:px-6">
        <summary>
          <span className="font-semibold text-ink-900">{label}</span>
          {active && <StatusChip tone="active" icon="clock" className="ml-3">Search pending</StatusChip>}
          <span className="ml-3 tabular-nums">Searches started for {attempted} of {eligibleCount} campuses</span>
          <span className="ml-3 tabular-nums">{count(candidates, "AI candidate")}</span>
        </summary>
        <div className="mt-3 space-y-3">
          <div className="space-y-1">
            <p>
              {!controlsError && (paused
                ? "Checks on existing sources continue while discovery is paused."
                : `Scheduled discovery searches up to ${dailyLimit} ${dailyLimit === 1 ? "campus" : "campuses"} each day at ${scheduleUtc} UTC.`)}
              {" "}{rankings
                ? "Review each reported result before sharing the university announcement. Results never change match scores."
                : "AI candidates require counselor review before students or families can see them."}
            </p>
            <p className="meta">
              {eligibleCount} of {targetCount} campuses in scope · {count(pages, "page")} examined
              {lastRun ? <> · Last run <time dateTime={lastRun}>{dates.format(new Date(lastRun))}</time></> : " · No runs yet"}
            </p>
          </div>
          {!controlsError && (discovery.canManage
            ? <DiscoveryControls discovery={discovery} rankings={rankings} />
            : <p className="meta">Only owners and admins of the designated firm can start searches or change the schedule.</p>)}
          <h2 className="text-base">Search history</h2>
          {queued.length > 0 && (
            <ul aria-label="Queued searches" className="space-y-1" aria-live="polite">
              {queued.map((item) => (
                <li key={item.requestedAt + item.college} className="[overflow-wrap:anywhere]">
                  <span className="font-semibold">{item.college}</span> · Queued{" "}
                  <time dateTime={item.requestedAt}>{dates.format(new Date(item.requestedAt))}</time>
                </li>
              ))}
            </ul>
          )}
          <p className="meta">
            Empty or failed searches qualify for two retries, after one day and then three more days.
            Retries count toward the daily limit and pause with the schedule.
          </p>
          {recent.length > 0 && (
            <ul aria-label={rankings ? "Recent ranking searches" : "Recent discovery runs"} className="divide-y divide-gray-200 border-t border-gray-200">
              {recent.slice(0, shown).map((run) => <RunDetails key={run.college + run.startedAt} run={run} />)}
            </ul>
          )}
          {recent.length > shown && (
            <Button type="button" size="sm" variant="outline" onClick={() => setShown(shown + pageSize)}>
              Show older searches
            </Button>
          )}
        </div>
      </details>
    </Card>
  );
}
