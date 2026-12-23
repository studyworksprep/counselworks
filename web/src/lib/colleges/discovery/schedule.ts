import { discoveryCampuses, eligibleCampuses } from "./targets";
import type { DiscoverySummary, RunStatus } from "./types";

export type DiscoveryRun = {
  scorecard_id: number; started_at: string; status: RunStatus; pages_checked: number; candidates: number;
};
export type Slot = { scorecard_id: number; run_day: string; slot: number };
const day = 86_400_000;

export function dailyLimit(value = process.env.COLLEGE_DISCOVERY_DAILY_LIMIT, key = process.env.ANTHROPIC_API_KEY) {
  return key?.trim() && value && /^(?:[1-9]|10)$/.test(value) ? Number(value) : 0;
}

export function rankingLimit() {
  return dailyLimit(process.env.COLLEGE_RANKING_DAILY_LIMIT ?? "0");
}

export function discoverySummary(runs: DiscoveryRun[], limit = dailyLimit(), eligible = eligibleCampuses): DiscoverySummary {
  // The query orders newest first, with a unique ID as tie breaker.
  return {
    targetCount: discoveryCampuses.size, eligibleCount: eligible.size, dailyLimit: limit,
    attempted: new Set(runs.map((r) => r.scorecard_id)).size,
    pages: runs.reduce((n, r) => n + r.pages_checked, 0),
    candidates: runs.reduce((n, r) => n + r.candidates, 0),
    lastRun: runs[0]?.started_at ?? null,
    recent: runs.slice(0, 5).map((r) => ({
      college: discoveryCampuses.get(r.scorecard_id)?.name ?? "Former campus",
      startedAt: r.started_at, status: r.status, pages: r.pages_checked, candidates: r.candidates,
    })),
  };
}

// Give every campus a first pass before repeating. Within a pass, use active
// list frequency first, then UNITID. Failed and empty attempts use a slot too.
export function planSlots(priority: number[], attempts: Slot[], limit: number, now = Date.now(), eligible = eligibleCampuses): Slot[] {
  const today = new Date(now).toISOString().slice(0, 10);
  const used = new Set<number>();
  const latest = new Map<number, string>();
  for (const a of attempts) {
    if (a.run_day === today) used.add(a.slot);
    if ((latest.get(a.scorecard_id) ?? "") < a.run_day) latest.set(a.scorecard_id, a.run_day);
  }
  const cutoff = new Date(now - 30 * day).toISOString().slice(0, 10);
  const order = [...new Set([...priority, ...eligible.keys()])]
    .filter((id) => eligible.has(id) && (latest.get(id) ?? "") <= cutoff)
    .sort((a, b) => (latest.get(a) ?? "").localeCompare(latest.get(b) ?? ""));
  const result: Slot[] = [];
  for (let slot = 1; slot <= limit && result.length + used.size < limit && order.length; slot++) {
    if (!used.has(slot)) result.push({ scorecard_id: order.shift()!, run_day: today, slot });
  }
  return result;
}
