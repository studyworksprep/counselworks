import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { planDiscovery, runDiscovery } from "@/lib/colleges/discovery/worker";
import { discoveryCampuses } from "@/lib/colleges/discovery/targets";
import { planSlots, rankingLimit } from "@/lib/colleges/discovery/schedule";
import { dueRankingPages, refreshRankingPage } from "@/lib/colleges/rankings/worker";
import { buildRankingObservation, type RankingCheck } from "@/lib/colleges/rankings/observations";

const { crawl, fetchPage, parse } = vi.hoisted(() => ({ crawl: vi.fn(), fetchPage: vi.fn(), parse: vi.fn() }));
vi.mock("@/lib/colleges/discovery/ranking-pages", async (original) => ({
  ...await original<typeof import("@/lib/colleges/discovery/ranking-pages")>(),
  discoverRankingPages: crawl, fetchRankingPage: fetchPage,
}));
vi.mock("@/lib/ai/client", async (original) => ({
  ...await original<typeof import("@/lib/ai/client")>(), getAnthropicClient: () => ({ messages: { parse } }),
}));

const campus = discoveryCampuses.get(139658)!;
const slot = { scorecard_id: campus.unitId, run_day: new Date().toISOString().slice(0, 10), slot: 1 };
const claim = {
  provider: "usnews" as const, edition: new Date().getUTCFullYear(), page: 0,
  attribution: "U.S. News Best Colleges " + new Date().getUTCFullYear(),
  category: "National Universities", group: "Overall", program: null, value: "#23", tied: null,
  evidence: "Emory placed No. 23 among national universities.",
};
const teaching = { ...claim, category: "Undergraduate Teaching", value: "#19",
  evidence: "The university placed No. 19 for undergraduate teaching." };
const page = { url: "https://news.emory.edu/stories/rankings", html: "<main>Unsent HTML</main>",
  title: claim.attribution, text: [claim.evidence, teaching.evidence].join(" ") };
const observations = [claim, teaching].map((c) => ({ ...buildRankingObservation(campus, c, page)!, revision: "old" }));
const runs = "college_ranking_runs";

function database(rows: RankingCheck[] = [], duplicate = false) {
  const writes: { table: string; data: unknown; query: URLSearchParams }[] = [];
  const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(String(input));
    const table = pathname.split("/").at(-1)!;
    if (table === "college_discovery_priority") return Response.json([{ scorecard_id: 132903 }]);
    if (init?.method === "GET") {
      if (table === runs) return Response.json([], { headers: { "Content-Range": "*/0" } });
      if (searchParams.get("status")?.includes("changed")) return Response.json([]);
      return Response.json(rows);
    }
    writes.push({ table, data: JSON.parse(String(init?.body)), query: searchParams });
    if (table === runs && init?.method === "POST") {
      if (duplicate) return Response.json({ code: "23505" }, { status: 409 });
      return Response.json({ id: "run" });
    }
    return Response.json([{ source_id: observations[0].source_id }]);
  });
  return { db: createClient("https://fixture.invalid", "test", { global: { fetch: request } }), writes };
}

describe("university ranking jobs", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    vi.stubEnv("COLLEGE_DISCOVERY_DAILY_LIMIT", "3");
    vi.stubEnv("COLLEGE_RANKING_DAILY_LIMIT", "1");
    crawl.mockResolvedValue([page]);
    fetchPage.mockResolvedValue(page);
    parse.mockResolvedValue({ parsed_output: { claims: [claim, teaching] }, usage: { input_tokens: 70, output_tokens: 42 } });
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

  it("plans all 250 distinct campuses before repeats and starts with the checked Emory URL", async () => {
    const { db, writes } = database();
    expect(await planDiscovery(db, Date.now(), "rankings")).toEqual([slot]);
    expect(writes[0].table).toBe(runs);
    const attempted: typeof slot[] = [];
    for (let n = 0; n < 25; n++) {
      const scheduled = planSlots([], attempted, 10, Date.now() + n * 86_400_000, discoveryCampuses);
      attempted.push(...scheduled);
    }
    expect(new Set(attempted.map((s) => s.scorecard_id)).size).toBe(250);
  });

  it("reserves an independent slot, preserves the approved citation and adds another result from the same URL", async () => {
    const { db, writes } = database([observations[0]]);
    expect(await runDiscovery(db, slot, "rankings")).toBe("complete");
    expect(writes.map((w) => w.table)).toEqual([runs, "college_source_checks", runs]);
    expect(writes[1].data).toMatchObject([{ source_id: observations[1].source_id, status: "review",
      ranking: { category: teaching.category, value: "#19" } }]);
    expect(writes[2].data).toMatchObject({ candidates: 1, input_tokens: 70, output_tokens: 42, pages_checked: 1 });
    expect(parse).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(parse.mock.calls[0])).not.toMatch(/news\.emory\.edu|Unsent HTML|student_id|firm_id/);
  });

  it("does not borrow a general slot, bill twice, or forward raw errors", async () => {
    expect(await runDiscovery(database([], true).db, slot, "rankings")).toBe("reserved");
    expect(await runDiscovery(database().db, { ...slot, slot: 2 }, "rankings")).toBe("skipped");
    for (const value of [undefined, "", "11", "0", "3.1"]) {
      vi.stubEnv("COLLEGE_RANKING_DAILY_LIMIT", value);
      expect(rankingLimit()).toBe(0);
      expect(await runDiscovery(database().db, slot, "rankings")).toBe("skipped");
    }
    expect(crawl).not.toHaveBeenCalled();
    vi.stubEnv("COLLEGE_RANKING_DAILY_LIMIT", "1");
    const { db, writes } = database();
    parse.mockRejectedValueOnce(new Error("private result"));
    expect(await runDiscovery(db, slot, "rankings")).toBe("failed");
    expect(JSON.stringify(writes)).not.toContain("private result");
  });

  it("groups a page into one model-free fetch, ties writes to revisions and withdraws changed evidence", async () => {
    vi.stubEnv("COLLEGE_RANKING_DAILY_LIMIT", "0");
    const { db, writes } = database(observations);
    const due = await dueRankingPages(db);
    expect(due).toEqual([observations.map((r) => r.source_id)]);
    fetchPage.mockResolvedValueOnce({ ...page, text: "Correction. " + page.text });
    expect(await refreshRankingPage(db, due[0])).toBe("checked");
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(parse).not.toHaveBeenCalled();
    expect(writes).toHaveLength(2);
    for (const write of writes) {
      expect(write.query.get("revision")).toBe("eq.old");
      expect(write.data).toMatchObject({ status: "changed" });
    }
  });
});
