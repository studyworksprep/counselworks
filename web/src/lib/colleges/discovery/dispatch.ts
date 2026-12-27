import type { SupabaseClient } from "@supabase/supabase-js";
import { effectiveLimit, type DiscoveryConfig } from "./schedule";
import type { DiscoveryFeed } from "./types";
import { runDiscovery } from "./worker";

type Request = { id: string; feed: DiscoveryFeed; scorecard_id: number; slot: number; run_day: string };

// Check at the configured minute, then every five minutes and at the end
// of the UTC day. A delayed invocation must use the day it actually runs.
export async function discoveryTick(db: SupabaseClient, timestamp: number) {
  const now = new Date(timestamp);
  const minute = now.toISOString().slice(11, 16);
  const today = now.toISOString().slice(0, 10);
  const catchUp = now.getUTCMinutes() % 5 === 0 || minute === "23:59";
  const schedules = db.from("college_discovery_settings").select("feed,daily_limit,schedule_utc");
  const [settings, pending] = await Promise.all([
    (catchUp ? schedules.lte("schedule_utc", minute) : schedules.eq("schedule_utc", minute))
      .returns<DiscoveryConfig[]>(),
    db.from("college_discovery_requests").select("id,feed,scorecard_id,run_day,slot")
      .eq("status", "pending").order("requested_at").limit(6).returns<Request[]>(),
  ]);
  if (settings.error || pending.error) throw new Error("Unable to read discovery schedule");
  if (minute.endsWith(":00")) {
    // A terminated worker may leave a request in progress. A lost reservation
    // is never automatically billed a second time on the same day.
    const cutoff = new Date(Date.now() - 3600_000).toISOString();
    const repair = await db.from("college_discovery_requests").update({ status: "failed" })
      .eq("status", "processing").lt("requested_at", cutoff);
    if (repair.error) throw new Error("Unable to reconcile manual requests");
    for (const table of ["college_discovery_runs", "college_ranking_runs"]) {
      const stale = await db.from(table).update({ status: "failed", finished_at: new Date().toISOString() })
        .eq("status", "running").lt("started_at", cutoff);
      if (stale.error) throw new Error("Unable to reconcile stale discovery");
    }
  }
  // Avoid scanning campus history on every catch-up tick. Even failed or
  // in-flight reservations spend a slot. The worker still reserves atomically.
  const due: DiscoveryConfig[] = [];
  for (const config of settings.data) {
    const limit = effectiveLimit(config.feed, config);
    if (!limit) continue;
    const table = config.feed === "rankings" ? "college_ranking_runs" : "college_discovery_runs";
    const used = await db.from(table).select("slot").eq("run_day", today)
      .neq("origin", "manual").limit(limit);
    if (used.error) throw new Error("Unable to read discovery reservations");
    if (used.data.length < limit) due.push(config);
  }
  return { due, requests: pending.data, plannedAt: timestamp };
}

export async function runRequestedDiscovery(db: SupabaseClient, request: Request) {
  const claim = await db.from("college_discovery_requests").update({ status: "processing" })
    .eq("id", request.id).eq("status", "pending").select("id");
  if (claim.error) throw new Error("Unable to claim discovery request");
  if (claim.data.length !== 1 || claim.data[0].id !== request.id) return "reserved";
  const { scorecard_id, run_day, slot, feed } = request;
  let outcome = "failed";
  try {
    outcome = await runDiscovery(db, { scorecard_id, run_day, slot, origin: "manual" }, feed);
    return outcome;
  } finally {
    const status = ["failed", "skipped"].includes(outcome) ? "failed" : "done";
    const finished = await db.from("college_discovery_requests").update({ status })
      .eq("id", request.id).eq("status", "processing");
    if (finished.error) throw new Error("Unable to close discovery request");
  }
}
