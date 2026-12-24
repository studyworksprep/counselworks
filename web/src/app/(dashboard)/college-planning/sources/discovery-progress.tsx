import { Card } from "@/components/ui/card";
import type { DiscoverySummary, RunStatus } from "@/lib/colleges/discovery/types";

const outcomes: Record<RunStatus, string> = {
  running: "In progress",
  complete: "Complete",
  no_pages: "No usable pages",
  no_facts: "No candidates found",
  failed: "Discovery failed",
};

const dates = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: "UTC", timeZoneName: "short",
});

function count(value: number, noun: string) {
  return `${value} ${noun}${value === 1 ? "" : "s"}`;
}

export function DiscoveryProgress({ discovery, rankings = false }: { discovery: DiscoverySummary; rankings?: boolean }) {
  const { targetCount, eligibleCount, dailyLimit, attempted, pages, candidates, lastRun, recent } = discovery;
  const label = rankings
    ? dailyLimit === 0 ? "Ranking discovery paused" : "Ranking discovery"
    : dailyLimit === 0 ? "Discovery paused" : "Source discovery";
  return (
    <Card className="mb-4">
      <details className="px-5 py-3 text-sm text-gray-700 sm:px-6">
        <summary>
          <span className="font-semibold text-ink-900">{label}</span>
          <span className="ml-3 inline-block tabular-nums">Searches started for {attempted} of {eligibleCount} campuses</span>
          <span className="ml-3 inline-block tabular-nums">{count(candidates, "AI candidate")}</span>
        </summary>
        <div className="mt-3 space-y-2">
          <p>
            {dailyLimit === 0
              ? "Checks on existing sources continue while discovery is paused."
              : `Scheduled discovery searches up to ${dailyLimit} ${dailyLimit === 1 ? "campus" : "campuses"} each day.`}
            {" "}{rankings
              ? "Review each reported result before sharing the university announcement. Results never change match scores."
              : "AI candidates require counselor review before students or families can see them."}
          </p>
          <p className="meta">
            {eligibleCount} of {targetCount} campuses in scope · {count(pages, "page")} examined
            {lastRun ? <> · Last run <time dateTime={lastRun}>{dates.format(new Date(lastRun))}</time></> : " · No runs yet"}
          </p>
          {recent.length > 0 && (
            <ul aria-label={rankings ? "Recent ranking searches" : "Recent discovery runs"} className="divide-y divide-gray-200 border-t border-gray-200">
              {recent.map((run) => (
                <li key={`${run.college}-${run.startedAt}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-2 pb-2 last:pb-0">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="font-medium text-ink-900">{run.college}</p>
                    <time className="meta" dateTime={run.startedAt}>{dates.format(new Date(run.startedAt))}</time>
                  </div>
                  <div className="sm:text-right">
                    <p>{outcomes[run.status]}</p>
                    <p className="meta tabular-nums">{count(run.pages, "page")} · {count(run.candidates, "candidate")}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </Card>
  );
}
