import { discoveryCampuses, eligibleCampuses } from "./targets";
import type { DiscoveryFeed, DiscoveryOrigin, DiscoverySummary, RunStatus } from "./types";
import type { PageDiagnostic } from "./diagnostics";

type Attempt = { scorecard_id: number; status?: RunStatus; origin?: DiscoveryOrigin; retry_count?: number };
export type DiscoveryRun = Attempt & {
  started_at: string; status: RunStatus; pages_checked: number; candidates: number; diagnostics?: PageDiagnostic[];
};
export type Slot = Attempt & { run_day: string; slot: number; started_at?: string };
export type DiscoveryConfig = { feed: DiscoveryFeed; daily_limit: number | null; schedule_utc: string; can_manage?: boolean };
export type PendingRequest = { feed: DiscoveryFeed; scorecard_id: number; requested_at: string };
const day = 86_400_000;
const retryDays = [1, 3];

export function dailyLimit(value = process.env.COLLEGE_DISCOVERY_DAILY_LIMIT, key = process.env.ANTHROPIC_API_KEY) {
  return key?.trim() && value && /^(?:[1-9]|10)$/.test(value) ? Number(value) : 0;
}

export function rankingLimit() {
  return dailyLimit(process.env.COLLEGE_RANKING_DAILY_LIMIT ?? "0");
}

export function effectiveLimit(feed: DiscoveryFeed, config?: DiscoveryConfig) {
  if (config?.daily_limit != null) return dailyLimit(String(config.daily_limit));
  return feed === "rankings" ? rankingLimit() : dailyLimit();
}

function retryDate(run: Attempt, date: string) {
  const delay = retryDays[run.retry_count ?? 0];
  if (!delay || !run.status || !["failed", "no_pages", "no_facts"].includes(run.status)) return null;
  return new Date(Date.parse(date.slice(0, 10)) + delay * day).toISOString().slice(0, 10);
}

// Read diagnostics for the last 40 runs only. Keep totals for the entire ledger.
export function discoverySummary(runs: DiscoveryRun[], limit = dailyLimit(), eligible = eligibleCampuses,
  config?: DiscoveryConfig, requests: PendingRequest[] = []): DiscoverySummary {
  const canManage = config?.can_manage === true;
  const seen = new Set<number>();
  return {
    scheduleUtc: config?.schedule_utc.slice(0, 5) ?? (eligible === discoveryCampuses ? "06:37" : "05:17"),
    canManage,
    campuses: canManage ? Array.from(eligible.values(), ({ unitId, name }) => ({ unitId, name }))
      .sort((a, b) => a.name.localeCompare(b.name)) : [],
    pending: requests.filter((r) => r.feed === config?.feed).map((r) => ({
      college: eligible.get(r.scorecard_id)?.name ?? "Former campus", requestedAt: r.requested_at,
    })),
    targetCount: discoveryCampuses.size, eligibleCount: eligible.size, dailyLimit: limit,
    attempted: new Set(runs.map((r) => r.scorecard_id)).size,
    pages: runs.reduce((n, r) => n + r.pages_checked, 0),
    candidates: runs.reduce((n, r) => n + r.candidates, 0),
    lastRun: runs[0]?.started_at ?? null,
    recent: runs.slice(0, 40).map((r) => {
      const retryOn = seen.has(r.scorecard_id) ? null : retryDate(r, r.started_at);
      seen.add(r.scorecard_id);
      return {
        college: discoveryCampuses.get(r.scorecard_id)?.name ?? "Former campus",
        startedAt: r.started_at, status: r.status, pages: r.pages_checked, candidates: r.candidates,
        trigger: r.origin ?? "scheduled", diagnostics: r.diagnostics ?? [], retryOn,
      };
    }),
  };
}

// Retry empty/failed searches twice inside the scheduled budget. A later
// success (including a manual search) supersedes any outstanding retry.
export function planSlots(priority: number[], attempts: Slot[], limit: number, now = Date.now(), eligible = eligibleCampuses): Slot[] {
  const today = new Date(now).toISOString().slice(0, 10);
  const used = new Set<number>();
  const latest = new Map<number, Slot>();
  for (const a of attempts) {
    if (a.run_day === today && a.origin !== "manual") used.add(a.slot);
    const previous = latest.get(a.scorecard_id);
    if (!previous || (a.started_at ?? a.run_day) >= (previous.started_at ?? previous.run_day)) latest.set(a.scorecard_id, a);
  }
  const cutoff = new Date(now - 30 * day).toISOString().slice(0, 10);
  const previousDay = (id: number) => latest.get(id)?.run_day ?? "";
  const retries = new Map<number, string>();
  for (const [id, run] of latest) {
    const due = retryDate(run, run.run_day);
    if (due && due <= today) retries.set(id, due);
  }
  const order = [...new Set([...priority, ...eligible.keys()])]
    .filter((id) => eligible.has(id) && (retries.has(id) || previousDay(id) <= cutoff))
    .sort((a, b) => (retries.get(a) ?? "z").localeCompare(retries.get(b) ?? "z") ||
      previousDay(a).localeCompare(previousDay(b)));
  const result: Slot[] = [];
  for (let slot = 1; slot <= limit && result.length + used.size < limit && order.length; slot++) {
    if (used.has(slot)) continue;
    const scorecard_id = order.shift()!;
    const next: Slot = { scorecard_id, run_day: today, slot };
    if (retries.has(scorecard_id)) {
      next.origin = "retry";
      next.retry_count = (latest.get(scorecard_id)?.retry_count ?? 0) + 1;
    }
    result.push(next);
  }
  return result;
}
