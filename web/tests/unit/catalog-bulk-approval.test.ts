import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { approveDiscrepancyTypes, updateCatalogAutoApproval } from "@/lib/actions/college-discrepancies";
import { AUTO_APPROVE_TYPES, CATALOG_TYPES, DUPLICATE_LINK_TYPE } from "@/lib/constants/catalog-review";

const { rpc, resolveUserAndFirm } = vi.hoisted(() => ({ rpc: vi.fn(), resolveUserAndFirm: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({ rpc }), createServerClient: vi.fn() }));
vi.mock("@/lib/auth/resolve", () => ({ resolveUserAndFirm }));
vi.mock("@/lib/queue/inngest", () => ({ inngest: { send: vi.fn() } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const asOf = "2026-12-27T15:00:00.123456+00:00";

describe("catalog bulk approval", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    resolveUserAndFirm.mockResolvedValue({ role: "firm_owner", firmId: "firm", dbUserId: "owner" });
    rpc.mockResolvedValue({ data: { applied: 1, current: 2, changed: 0 }, error: null });
  });

  it("agrees with the types the database accepts", () => {
    const sql = readFileSync("supabase/migrations/00087_catalog_bulk_approval.sql", "utf8");
    const listed = sql.slice(sql.indexOf("<@ ARRAY["), sql.indexOf("])")).match(/'[a-z_]+:[a-z]+'/g) ?? [];
    expect(listed.map((t) => t.slice(1, -1)).sort()).toEqual([...AUTO_APPROVE_TYPES].sort());
    expect(CATALOG_TYPES).toEqual([...AUTO_APPROVE_TYPES, DUPLICATE_LINK_TYPE]);
  });

  it("sends the chosen types with the caller's firm and the time the counts were read", async () => {
    expect(await approveDiscrepancyTypes({ types: ["city:fill"], asOf })).toEqual({ applied: 1, current: 2, changed: 0 });
    expect(rpc).toHaveBeenCalledWith("approve_catalog_types", {
      p_firm: "firm", p_actor: "owner", p_types: ["city:fill"], p_as_of: asOf,
    });
  });

  it("rejects empty, unknown and link-type choices before the database", async () => {
    expect(await approveDiscrepancyTypes({ types: [], asOf })).toHaveProperty("error");
    expect(await approveDiscrepancyTypes({ types: ["slug:fill"], asOf })).toHaveProperty("error");
    expect(await updateCatalogAutoApproval([DUPLICATE_LINK_TYPE])).toHaveProperty("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("can turn all auto-approval off", async () => {
    expect(await updateCatalogAutoApproval([])).toEqual({ success: true });
    expect(rpc).toHaveBeenCalledWith("save_catalog_auto_approval", { p_firm: "firm", p_actor: "owner", p_types: [] });
  });

  it.each(["student", "parent_guardian", "counselor", "tutor"])("refuses %s", async (role) => {
    resolveUserAndFirm.mockResolvedValue({ role, firmId: "firm", dbUserId: "x" });
    expect(await approveDiscrepancyTypes({ types: ["city:fill"], asOf })).toHaveProperty("error");
    expect(await updateCatalogAutoApproval(["city:fill"])).toHaveProperty("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports a refusal from the database", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await approveDiscrepancyTypes({ types: ["city:fill"], asOf })).toHaveProperty("error");
    expect(await updateCatalogAutoApproval(["city:fill"])).toHaveProperty("error");
  });
});
