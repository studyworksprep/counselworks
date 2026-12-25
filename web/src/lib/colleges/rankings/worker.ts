import { pageDiagnostic, type PageDiagnostic } from "../discovery/diagnostics";
import type { SupabaseClient } from "@supabase/supabase-js";
import { discoverRankingPages, fetchRankingPage, rankingUrl } from "../discovery/ranking-pages";
import { discoveryCampuses } from "../discovery/targets";
import type { DiscoveryCampus, DiscoveryCounters, RunStatus } from "../discovery/types";
import { checkColumns } from "../discovery/evidence";
import { extractRankings } from "./extract";
import { recheckRanking, type RankingCheck } from "./observations";

const table = "college_source_checks";
const day = 86_400_000;

export async function processRankingCampus(db: SupabaseClient, campus: DiscoveryCampus, counters: DiscoveryCounters, diagnostics?: PageDiagnostic[]): Promise<RunStatus> {
  const pages = (await discoverRankingPages(campus, fetch, diagnostics)).filter((p) => rankingUrl(campus, p.url)?.href === p.url);
  counters.pages_checked = pages.length;
  if (!pages.length) return "no_pages";

  // Even a previously cited page can gain a new category or edition. Scan
  // it again on the next campus sweep without revising healthy citations
  // just because the model chose a different excerpt this time.
  const { rows, usage } = await extractRankings(campus, pages, diagnostics);
  counters.input_tokens = usage.input_tokens;
  counters.output_tokens = usage.output_tokens;
  if (!rows.length) return "no_facts";
  const existing = await db.from(table).select(checkColumns + ",ranking")
    .eq("category", "ranking").eq("scorecard_id", campus.unitId)
    .in("source_id", rows.map((row) => row.source_id)).returns<RankingCheck[]>();
  if (existing.error) throw new Error("Unable to read previous university reports");
  const keep = new Set(existing.data.filter((r) => r.status === "review" &&
    recheckRanking(r, pages.find((p) => p.url === r.source_url) ?? null).status === "review")
    .map((r) => r.source_id));
  const updates = rows.filter((row) => !keep.has(row.source_id));
  for (const page of pages) {
    if (rows.some((r) => r.source_url === page.url) && !updates.some((r) => r.source_url === page.url)) {
      pageDiagnostic(diagnostics, page.url, "Already on file");
    }
  }
  if (updates.length) {
    const saved = await db.from(table).upsert(updates, { onConflict: "source_id" }).select("source_id");
    if (saved.error) throw new Error("Unable to save ranking observations");
    counters.candidates = saved.data.length;
  }
  return "complete";
}

// Group by page so several results from one announcement need one request.
// Inngest stores opaque claim IDs only. Protect capacity for healthy pages.
export async function dueRankingPages(db: SupabaseClient, now = Date.now()) {
  async function due(healthy: boolean) {
    const rows = await db.from(table).select("source_id,source_url,scorecard_id")
      .eq("category", "ranking").in("status", healthy ? ["review"] : ["changed", "unavailable"])
      .lte("checked_at", new Date(now - (healthy ? 7 : 1) * day).toISOString())
      .order("checked_at").order("source_id").limit(900);
    if (rows.error) throw new Error("Unable to schedule university ranking checks");
    return rows.data;
  }
  const [healthy, retries] = await Promise.all([due(true), due(false)]);
  const groups = new Map<string, string[]>();
  function include(rows: typeof healthy, budget: number) {
    for (const row of rows) {
      const key = row.scorecard_id + "/" + row.source_url;
      let ids = groups.get(key);
      if (!ids) {
        if (!budget) continue;
        budget--;
        groups.set(key, ids = []);
      }
      if (ids.length < 24) ids.push(row.source_id);
    }
  }
  include(healthy, 180);
  include(retries, 40);
  return [...groups.values()];
}

export async function refreshRankingPage(db: SupabaseClient, ids: string[]) {
  if (!ids.length || ids.length > 24) return "retired";
  const checks = await db.from(table).select(checkColumns + ",ranking")
    .eq("category", "ranking").in("source_id", ids).returns<RankingCheck[]>();
  if (checks.error) throw new Error("Unable to read university ranking checks");
  if (!checks.data.length) return "retired";
  const { scorecard_id: unit, source_url: url } = checks.data[0];
  const campus = discoveryCampuses.get(unit);
  const page = campus && rankingUrl(campus, url)?.href === url ? await fetchRankingPage(campus, url) : null;
  for (const row of checks.data) {
    if (row.source_url !== url || row.scorecard_id !== unit) continue;
    const saved = await db.from(table).update(recheckRanking(row, page))
      .eq("source_id", row.source_id).eq("revision", row.revision);
    if (saved.error) throw new Error("Unable to refresh a university ranking");
  }
  return "checked";
}
