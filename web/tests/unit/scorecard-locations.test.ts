import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { syncCollegeScorecard } from "@/lib/actions/colleges";
import { POST } from "@/app/api/colleges/bulk-sync/route";
import {
  scorecardLocationFill,
  scorecardToColumns,
  type ScorecardResult,
} from "@/lib/scorecard/client";

const catalog = {
  name: "Example College, Main Campus",
  scorecard_id: 123456,
  city: null,
  state_region: null,
  website_url: null,
  college_discrepancy_flags: [],
};
const result = {
  id: 123456,
  "school.name": "Example College-Main Campus",
  "school.city": " Miami ",
  "school.state": "fl",
  "school.school_url": "example.edu/admissions/",
} as ScorecardResult;

describe("location fills on manual Scorecard sync", () => {
  it("fills missing fields on a confirmed campus without changing the metrics mapper", () => {
    expect(scorecardLocationFill(catalog, result)).toEqual({
      city: "Miami",
      state_region: "FL",
      website_url: "https://example.edu/admissions/",
    });
    expect(scorecardToColumns(result)).not.toHaveProperty("city");
  });

  it("preserves curated data even when only one field is blank", () => {
    expect(scorecardLocationFill({
      ...catalog, city: " Miami ", state_region: "\t", website_url: "https://my.example.edu/",
    }, result)).toEqual({ state_region: "FL" });
  });

  it.each([
    { scorecard_id: null },
    { scorecard_id: 777777 },
    { name: "Example College, West Campus" },
    { city: "West Miami" },
    { state_region: "MA" },
    { college_discrepancy_flags: [{ status: "pending" }] },
  ])("leaves an unresolved match to staff review (%o)", (overrides) => {
    expect(scorecardLocationFill({ ...catalog, ...overrides }, result)).toEqual({});
  });

  it.each([
    "javascript:alert(1)", "data:text/html,fake", "https://user@fake.edu/",
    "example.edu\\@other.org", "https://localhost", "http://127.0.0.1/",
  ])("omits invalid school website %s", (site) => {
    expect(scorecardLocationFill(catalog, { ...result, "school.school_url": site }))
      .not.toHaveProperty("website_url");
  });
});

const state = vi.hoisted(() => ({ role: null as string | null, db: vi.fn() }));
vi.mock("@/lib/auth/resolve", async () => ({
  resolveUserAndFirm: async () => state.role ? { role: state.role } : null,
  isStaffRole: (await import("@/lib/constants/roles")).isStaffRole,
}));
vi.mock("@/lib/db/client", () => ({ createServerClient: state.db }));

describe("manual Scorecard sync access", () => {
  const request = () => new NextRequest("https://example.org/api/colleges/bulk-sync", {
    method: "POST", body: JSON.stringify({ mode: "unsynced" }),
  });

  beforeEach(() => {
    state.db.mockReset();
    state.role = null;
  });

  it.each([null, "student", "parent_guardian", "unknown"])("blocks %s on both paths", async (role) => {
    state.role = role;
    expect(await syncCollegeScorecard("id")).toHaveProperty("error");
    expect((await POST(request())).status).toBe(role ? 403 : 401);
    expect(state.db).not.toHaveBeenCalled();
  });

  it.each(["firm_admin", "counselor"])("keeps %s on the staff sync path", async (role) => {
    state.role = role;
    const query = {
      from: () => query, select: () => query, eq: () => query,
      order: () => query, limit: () => query, is: () => ({ data: [] }),
      single: async () => ({ data: null }), insert: vi.fn(),
    };
    state.db.mockReturnValue(query);
    expect(await syncCollegeScorecard("id")).toEqual({ error: "College not found" });
    expect((await POST(request())).status).toBe(200);
    expect(state.db).toHaveBeenCalledTimes(2);
  });
});
