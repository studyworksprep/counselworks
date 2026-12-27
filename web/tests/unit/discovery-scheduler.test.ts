import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { discoveryTick, runRequestedDiscovery } from "@/lib/colleges/discovery/dispatch";
import { discoverySummary, effectiveLimit, planSlots, type DiscoveryConfig, type Slot } from "@/lib/colleges/discovery/schedule";
import { discoveryCampuses } from "@/lib/colleges/discovery/targets";
import { runDiscovery } from "@/lib/colleges/discovery/worker";

vi.mock("@/lib/colleges/discovery/worker", () => ({ runDiscovery: vi.fn() }));
const emory = 139658;
const other = 134130;
const today = Date.UTC(2026, 11, 25, 6, 37);
const day = 86_400_000;
const empty: Slot = { scorecard_id: emory, slot: 1, run_day: "2026-12-25", status: "no_facts" };
const plan = (attempts: Slot[], days: number, limit = 1) =>
  planSlots([other, emory], attempts, limit, today + days * day, discoveryCampuses);
const request = { id: "test", feed: "rankings" as const, scorecard_id: emory, slot: 1, run_day: empty.run_day };
const rankings: DiscoveryConfig = { feed: "rankings", daily_limit: 3, schedule_utc: "06:37:00" };
const general: DiscoveryConfig = { feed: "general", daily_limit: 1, schedule_utc: "05:17:00" };
function fixture({ claimed = false, settings = [rankings], runs = {}, unavailable = false }: {
  claimed?: boolean; settings?: DiscoveryConfig[]; runs?: Record<string, Slot[]>; unavailable?: boolean;
} = {}) {
  const calls: { table: string; params: URLSearchParams; body: string }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").at(-1)!;
    calls.push({ table, params: url.searchParams, body: String(init?.body ?? "") });
    if (init?.method === "PATCH") return Response.json(claimed ? [] : [{ id: "test" }]);
    if (table === "college_discovery_settings") {
      const filter = url.searchParams.get("schedule_utc");
      const [operator, minute] = filter?.split(".") ?? [];
      return Response.json(settings.filter(({ schedule_utc }) =>
        operator === "lte" ? schedule_utc.slice(0, 5) <= minute : schedule_utc.slice(0, 5) === minute));
    }
    if (table.endsWith("_runs")) {
      if (unavailable) return Response.json({ message: "unavailable" }, { status: 403 });
      return Response.json((runs[table] ?? []).filter((slot) =>
        url.searchParams.get("run_day") === "eq." + slot.run_day &&
        url.searchParams.get("origin") !== "neq." + slot.origin));
    }
    return Response.json([request]);
  });
  return { db: createClient("https://fixture.invalid", "test", { global: { fetch } }), calls };
}

describe("shared discovery clock and quotas", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

  it.each(["failed", "no_pages", "no_facts"] as const)("backs off twice for %s then resumes ordinary rotation", (status) => {
    const initial = { ...empty, status };
    const first = plan([initial], 1)[0];
    expect(first).toMatchObject({ scorecard_id: emory, origin: "retry", retry_count: 1 });
    const attempts = [initial, { ...first, status }];
    expect(plan(attempts, 2)[0].scorecard_id).toBe(other);
    const second = plan(attempts, 4)[0];
    expect(second).toMatchObject({ scorecard_id: emory, origin: "retry", retry_count: 2 });
    expect(plan([...attempts, { ...second, status }], 8)[0].scorecard_id).toBe(other);
    expect(plan(attempts, 4, 0)).toEqual([]);
  });

  it("a same-day manual success supersedes retries without charging scheduled capacity", () => {
    const manual = { ...empty, origin: "manual" as const, status: "complete" as const, started_at: "2026-12-25T16:30:00Z" };
    expect(plan([manual], 0)[0].scorecard_id).toBe(other);
    expect(plan([manual, empty], 0)).toEqual([]);
    expect(plan([manual, empty], 1)[0].scorecard_id).toBe(other);
    const history = [manual, { ...manual, status: "no_facts" as const, started_at: "2026-12-25T06:37:00Z" }]
      .map((run) => ({ ...run, pages_checked: 2, candidates: 0 }));
    expect(discoverySummary(history).recent.map((r) => r.retryOn)).toEqual([null, null]);
    expect(discoverySummary(history.slice(1)).recent[0].retryOn).toBe("2026-12-26");
  });

  it("respects the configuration override, including a pause, and the model prerequisite", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    vi.stubEnv("COLLEGE_RANKING_DAILY_LIMIT", "1");
    const { db, calls } = fixture();
    const { requests, due } = await discoveryTick(db, today);
    expect(calls[0].params.get("schedule_utc")).toBe("eq.06:37");
    expect(calls[1].params.get("status")).toBe("eq.pending");
    expect(requests).toEqual([request]);
    expect(effectiveLimit("rankings", due[0])).toBe(3);
    expect(effectiveLimit("rankings", { ...due[0], daily_limit: 0 })).toBe(0);
    expect(effectiveLimit("rankings", { ...due[0], daily_limit: null })).toBe(1);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(effectiveLimit("rankings", due[0])).toBe(0);
  });

  it("catches both overdue feeds without starting early or blocking manual work", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    const { db, calls } = fixture({ settings: [general, rankings] });
    const at = (hour: number, minute: number) => Date.UTC(2026, 11, 25, hour, minute);
    expect((await discoveryTick(db, at(5, 15))).due).toEqual([]);
    expect((await discoveryTick(db, at(5, 17))).due).toEqual([general]);
    expect((await discoveryTick(db, at(6, 35))).due).toEqual([general]);
    expect(await discoveryTick(db, at(6, 38))).toMatchObject({ due: [], requests: [request] });
    const late = at(15, 25);
    expect(await discoveryTick(db, late)).toEqual({ due: [general, rankings], requests: [request], plannedAt: late });
    expect(calls.at(-1)?.params.get("run_day")).toBe("eq.2026-12-25");
    expect(calls.at(-1)?.params.get("origin")).toBe("neq.manual");
    expect(calls.at(-1)?.params.has("status")).toBe(false);
    expect((await discoveryTick(db, at(23, 59))).due).toEqual([general, rankings]);
    expect((await discoveryTick(db, at(24, 0))).due).toEqual([]);
  });

  it("counts spent, running and retry slots but ignores manual and prior-day reservations", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    const runs: Record<string, Slot[]> = {
      college_discovery_runs: [{ ...empty, status: "failed" }],
      college_ranking_runs: [
        { ...empty, origin: "retry", status: "running" }, { ...empty, slot: 2 },
        { ...empty, origin: "manual" }, { ...empty, slot: 3, run_day: "2026-12-24" },
      ],
    };
    const { db } = fixture({ settings: [general, rankings], runs });
    const late = today + 3 * 60_000;
    expect((await discoveryTick(db, late)).due).toEqual([rankings]);
    runs.college_ranking_runs.push({ ...empty, slot: 3, status: "complete" });
    expect((await discoveryTick(db, late + 5 * 60_000)).due).toEqual([]);
  });

  it("honors pauses and fails closed if a reservation check fails", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    vi.stubEnv("COLLEGE_RANKING_DAILY_LIMIT", "1");
    const { db } = fixture({ settings: [{ ...general, daily_limit: 0 }, { ...rankings, daily_limit: null }] });
    const late = today + 3 * 60_000;
    expect((await discoveryTick(db, late)).due.map((item) => item.feed)).toEqual(["rankings"]);
    await expect(discoveryTick(fixture({ unavailable: true }).db, late)).rejects.toThrow("reservations");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await discoveryTick(db, late)).due).toEqual([]);
  });

  it("processes a reserved manual request once and closes it even on worker failure", async () => {
    const { db, calls } = fixture();
    vi.mocked(runDiscovery).mockResolvedValue("complete");
    await expect(runRequestedDiscovery(db, request)).resolves.toBe("complete");
    expect(calls[0].params.get("status")).toBe("eq.pending");
    expect(runDiscovery).toHaveBeenCalledWith(db, { scorecard_id: emory, slot: 1, run_day: empty.run_day, origin: "manual" }, "rankings");
    expect(JSON.parse(calls[1].body)).toEqual({ status: "done" });
    await expect(runRequestedDiscovery(fixture({ claimed: true }).db, request)).resolves.toBe("reserved");
    expect(runDiscovery).toHaveBeenCalledTimes(1);
    vi.mocked(runDiscovery).mockRejectedValue(new Error("interrupted"));
    await expect(runRequestedDiscovery(db, request)).rejects.toThrow("interrupted");
    expect(JSON.parse(calls.at(-1)!.body)).toEqual({ status: "failed" });
  });
});
