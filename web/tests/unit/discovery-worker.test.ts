import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildObservation } from "@/lib/colleges/discovery/evidence";
import { eligibleCampuses } from "@/lib/colleges/discovery/targets";
import type { Candidate } from "@/lib/colleges/discovery/types";
import { planDiscovery, refreshDiscovery, runDiscovery } from "@/lib/colleges/discovery/worker";

const { crawl, fetchPage, parse } = vi.hoisted(() => ({ crawl: vi.fn(), fetchPage: vi.fn(), parse: vi.fn() }));
vi.mock("@/lib/colleges/discovery/pages", async (original) => ({
  ...await original<typeof import("@/lib/colleges/discovery/pages")>(), discoverPages: crawl, fetchPage,
}));
vi.mock("@/lib/ai/client", async (original) => ({
  ...await original<typeof import("@/lib/ai/client")>(), getAnthropicClient: () => ({ messages: { parse } }),
}));

const campus = eligibleCampuses.get(139658)!;
const slot = { scorecard_id: campus.unitId, slot: 1, run_day: new Date().toISOString().slice(0, 10) };
const candidate: Candidate = { page: 0, field: "cs", category: "major", title: "Computer Science", academicYear: null,
  evidence: "Bachelor of Science in Computer Science", summary: "Computer Science is available as a BS." };
const page = { url: "https://catalog.emory.edu/degrees", html: "<main>" + candidate.evidence + "</main>",
  text: candidate.evidence, title: "Undergraduate degrees" };
const check = { ...buildObservation(campus, candidate, page)!, revision: "original" };

function fixture(opts: { reserved?: boolean; prior?: string; existing?: typeof check } = {}) {
  const changes: { table: string; data: unknown; filters: URLSearchParams }[] = [];
  const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").at(-1)!;
    if (table === "college_discovery_priority") return Response.json([{ scorecard_id: campus.unitId }]);
    if (init?.method === "GET") {
      if (table === "college_discovery_runs") return Response.json([], { headers: { "Content-Range": "*/0" } });
      if (opts.existing) return Response.json([opts.existing]);
      return Response.json(opts.prior ? [{ source_id: check.source_id, status: opts.prior }] : []);
    }
    changes.push({ table, data: JSON.parse(String(init?.body)), filters: url.searchParams });
    if (table === "college_discovery_runs" && init?.method === "POST") {
      if (opts.reserved) return Response.json({ code: "23505" }, { status: 409 });
      return Response.json({ id: "job-id" });
    }
    return Response.json([{ source_id: check.source_id }]);
  });
  const db = createClient("https://fixture.invalid", "test-key", { global: { fetch: request } });
  return { db, changes, request };
}

describe("campus discovery worker", () => {
  beforeEach(() => {
    vi.stubEnv("COLLEGE_DISCOVERY_DAILY_LIMIT", "1");
    vi.stubEnv("ANTHROPIC_API_KEY", "fake");
    crawl.mockResolvedValue([page]);
    fetchPage.mockResolvedValue(page);
    parse.mockResolvedValue({ parsed_output: { candidates: [candidate] }, usage: { input_tokens: 125, output_tokens: 29 } });
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

  it("claims a priority campus before making one model request and writes only a review candidate and counters", async () => {
    const { db, changes } = fixture();
    expect(await planDiscovery(db)).toEqual([slot]);
    expect(await runDiscovery(db, slot)).toBe("complete");
    expect(changes.map((c) => c.table)).toEqual([
      "college_discovery_runs", "college_discovery_runs", "college_source_checks", "college_discovery_runs",
    ]);
    expect(changes[1].data).toEqual(slot);
    expect(changes[2].data).toMatchObject([{ source_id: check.source_id, status: "review", context_digest: check.context_digest }]);
    expect(changes[3].data).toMatchObject({ status: "complete", pages_checked: 1, candidates: 1, input_tokens: 125, output_tokens: 29 });
    expect(changes[3].filters.get("id")).toBe("eq.job-id");
    expect(parse).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(changes)).not.toContain("<main>");
  });

  it("never bills a duplicate, withdrawn or over-budget slot", async () => {
    const { db, request } = fixture({ reserved: true });
    expect(await runDiscovery(db, slot)).toBe("reserved");
    expect(await runDiscovery(db, { ...slot, slot: 2 })).toBe("skipped");
    vi.stubEnv("COLLEGE_DISCOVERY_DAILY_LIMIT", "0");
    expect(await runDiscovery(db, slot)).toBe("skipped");
    expect(request).toHaveBeenCalledTimes(1);
    expect(crawl).not.toHaveBeenCalled();
    expect(parse).not.toHaveBeenCalled();
  });

  it("avoids paraphrasing a healthy page, proposes replacements for changed pages and records failures safely", async () => {
    expect(await runDiscovery(fixture({ prior: "review" }).db, slot)).toBe("no_facts");
    crawl.mockResolvedValueOnce([{ ...page, url: "https://wrong.edu/" }]);
    expect(await runDiscovery(fixture().db, slot)).toBe("no_pages");
    expect(parse).not.toHaveBeenCalled();
    const { db, changes } = fixture({ prior: "changed" });
    parse.mockRejectedValueOnce(new Error("private response data"));
    expect(await runDiscovery(db, slot)).toBe("failed");
    expect(changes.at(-1)?.data).toMatchObject({ status: "failed", candidates: 0 });
    expect(JSON.stringify(changes)).not.toContain("private response data");
    expect(changes.every((r) => r.table === "college_discovery_runs")).toBe(true);
  });

  it("uses the pinned campus to recheck without AI and guards against racing newer observations", async () => {
    vi.stubEnv("COLLEGE_DISCOVERY_DAILY_LIMIT", "0");
    const { db, changes } = fixture({ existing: check });
    expect(await refreshDiscovery(db, check.source_id)).toBe("review");
    expect(changes[0].filters.get("revision")).toBe("eq.original");
    expect(changes[0].filters.get("source_id")).toBe("eq." + check.source_id);
    expect(parse).not.toHaveBeenCalled();
    const evil = fixture({ existing: { ...check, source_url: "https://attacker.invalid/" } });
    expect(await refreshDiscovery(evil.db, check.source_id)).toBe("retired");
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});
