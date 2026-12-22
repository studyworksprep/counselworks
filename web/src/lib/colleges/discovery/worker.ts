import type { SupabaseClient } from "@supabase/supabase-js";
import { readCollegeCatalog } from "../catalog";
import {
  buildObservation, checkColumns, discoveryId, eligiblePage, recheckObservation, type DiscoveryCheck,
} from "./evidence";
import { extractCandidates } from "./extract";
import { discoverPages, fetchPage } from "./pages";
import { dailyLimit, planSlots, type Slot } from "./schedule";
import { eligibleCampuses } from "./targets";
import type { RunStatus } from "./types";

const day = 86_400_000;
const runs = "college_discovery_runs";
const checks = "college_source_checks";

export async function planDiscovery(db: SupabaseClient, now = Date.now()) {
  // If the platform terminated a previous invocation, leave its slot spent.
  const stale = await db.from(runs).update({ status: "failed", finished_at: new Date(now).toISOString() })
    .eq("status", "running").lt("started_at", new Date(now - 60 * 60_000).toISOString());
  if (stale.error) throw new Error("Unable to reconcile discovery attempts");
  const limit = dailyLimit();
  if (!limit) return [];
  const [priority, attempts] = await Promise.all([
    db.rpc("college_discovery_priority"),
    readCollegeCatalog<Slot>((from, to, options) => db.from(runs).select("scorecard_id,run_day,slot", options)
      .order("run_day").order("slot").range(from, to)),
  ]);
  if (priority.error) throw new Error("Unable to load campus priority");
  return planSlots((priority.data ?? []).map((r: { scorecard_id: number }) => r.scorecard_id), attempts, limit, now);
}

// Keep page text, model output and provider errors inside this step. Inngest
// only stores a public campus ID, its slot and the final status.
export async function runDiscovery(db: SupabaseClient, slot: Slot) {
  const campus = eligibleCampuses.get(slot.scorecard_id);
  if (!campus || slot.slot > dailyLimit() || slot.run_day !== new Date().toISOString().slice(0, 10)) return "skipped";
  // Both the day/slot and day/campus pairs are unique, including on retry.
  const reservation = await db.from(runs).insert(slot).select("id").single();
  if (reservation.error?.code === "23505") return "reserved";
  if (reservation.error || !reservation.data) throw new Error("Unable to reserve discovery slot");
  const counters = { pages_checked: 0, candidates: 0, input_tokens: 0, output_tokens: 0 };
  let status: RunStatus = "no_pages";
  try {
    const found = (await discoverPages(campus)).filter((p) => eligiblePage(campus.unitId, p.url));
    counters.pages_checked = found.length;
    if (found.length) {
      const existing = await db.from(checks).select("source_id,status")
        .in("source_id", found.map((p) => discoveryId(campus.unitId, p.url)));
      if (existing.error) throw new Error("Unable to check previous discoveries");
      // A healthy citation is maintained by the direct page check. Avoid
      // paying for a new paraphrase or invalidating an unchanged approval.
      const keep = new Set(existing.data.filter((r) => r.status !== "changed").map((r) => r.source_id));
      const pages = found.filter((p) => !keep.has(discoveryId(campus.unitId, p.url)));
      status = "no_facts";
      if (pages.length) {
        const { candidates, usage } = await extractCandidates(campus, pages);
        counters.input_tokens = usage.input_tokens;
        counters.output_tokens = usage.output_tokens;
        const rows = candidates.map((c) => buildObservation(campus, c, pages[c.page])).filter((r) => r !== null);
        if (rows.length) {
          const saved = await db.from(checks).upsert(rows, { onConflict: "source_id" }).select("source_id");
          if (saved.error) throw new Error("Unable to save college discovery");
          counters.candidates = saved.data.length;
          if (counters.candidates) status = "complete";
        }
      }
    }
  } catch {
    // Do not forward raw SDK, page or database content to the job log.
    status = "failed";
  }
  const finish = await db.from(runs).update({ ...counters, status, finished_at: new Date().toISOString() })
    .eq("id", reservation.data.id);
  if (finish.error) throw new Error("Unable to record discovery outcome");
  return status;
}

// Continue direct, model-free rechecks when paid discovery is disabled.
// Reserve separate capacity so repeated failures cannot starve healthy facts.
export async function dueDiscoveries(db: SupabaseClient, now = Date.now()) {
  const due = async (healthy: boolean, limit: number) => {
    const rows = await db.from(checks).select("source_id").like("source_id", "discover-%")
      .in("scorecard_id", Array.from(eligibleCampuses.keys()))
      .in("status", healthy ? ["review"] : ["changed", "unavailable"])
      .lte("checked_at", new Date(now - (healthy ? 7 : 1) * day).toISOString())
      .order("checked_at").order("source_id").limit(limit);
    if (rows.error) throw new Error("Unable to load due discoveries");
    return rows.data.map((row) => row.source_id as string);
  };
  const [regular, retries] = await Promise.all([due(true, 150), due(false, 30)]);
  return [...regular, ...retries];
}

export async function refreshDiscovery(db: SupabaseClient, id: string) {
  const { data, error } = await db.from(checks).select(checkColumns).eq("source_id", id).maybeSingle<DiscoveryCheck>();
  if (error) throw new Error("Unable to load discovery");
  if (!data?.context_digest || !eligiblePage(data.scorecard_id, data.source_url) ||
      discoveryId(data.scorecard_id, data.source_url) !== id) return "retired";
  const campus = eligibleCampuses.get(data.scorecard_id)!;
  const changes = recheckObservation(data, await fetchPage(campus, data.source_url));
  if (!changes) return "retired";
  const saved = await db.from(checks).update(changes).eq("source_id", id).eq("revision", data.revision);
  if (saved.error) throw new Error("Unable to refresh discovery");
  return changes.status;
}
