import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { discoveryTick, runRequestedDiscovery } from "@/lib/colleges/discovery/dispatch";
import { discoverySummary, effectiveLimit, planSlots, type Slot } from "@/lib/colleges/discovery/schedule";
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
function fixture(claimed = false) {
  const calls: { table: string; params: URLSearchParams; body: string }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").at(-1)!;
    calls.push({ table, params: url.searchParams, body: String(init?.body ?? "") });
    if (init?.method === "PATCH") return Response.json(claimed ? [] : [{ id: "test" }]);
    if (table === "college_discovery_settings") return Response.json([{ feed: "rankings", daily_limit: 3, schedule_utc: "06:37:00" }]);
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

  it("processes a reserved manual request once and closes it even on worker failure", async () => {
    const { db, calls } = fixture();
    vi.mocked(runDiscovery).mockResolvedValue("complete");
    await expect(runRequestedDiscovery(db, request)).resolves.toBe("complete");
    expect(calls[0].params.get("status")).toBe("eq.pending");
    expect(runDiscovery).toHaveBeenCalledWith(db, { scorecard_id: emory, slot: 1, run_day: empty.run_day, origin: "manual" }, "rankings");
    expect(JSON.parse(calls[1].body)).toEqual({ status: "done" });
    await expect(runRequestedDiscovery(fixture(true).db, request)).resolves.toBe("reserved");
    expect(runDiscovery).toHaveBeenCalledTimes(1);
    vi.mocked(runDiscovery).mockRejectedValue(new Error("interrupted"));
    await expect(runRequestedDiscovery(db, request)).rejects.toThrow("interrupted");
    expect(JSON.parse(calls.at(-1)!.body)).toEqual({ status: "failed" });
  });
});
