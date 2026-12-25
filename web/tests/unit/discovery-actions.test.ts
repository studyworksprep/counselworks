import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestCollegeDiscovery, updateDiscoverySettings } from "@/lib/actions/college-discovery";

const { rpc, resolveUserAndFirm, revalidatePath } = vi.hoisted(() => ({
  rpc: vi.fn(), resolveUserAndFirm: vi.fn(), revalidatePath: vi.fn(),
}));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({ rpc }) }));
vi.mock("@/lib/auth/resolve", () => ({ resolveUserAndFirm }));
vi.mock("next/cache", () => ({ revalidatePath }));
const college = { feed: "rankings" as const, unitId: 139658 };
const settings = { feed: "general" as const, dailyLimit: 4, scheduleUtc: "05:48" };

describe("discovery controls", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    resolveUserAndFirm.mockResolvedValue({ role: "firm_owner", firmId: "firm", dbUserId: "owner" });
    rpc.mockResolvedValue({ data: "request", error: null });
  });
  afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

  it("accepts only a known campus, explicit UTC minute and allowed limit", async () => {
    for (const input of [{ ...college, unitId: 123 }, { ...college, url: "https://example.edu" },
      { feed: "general" as const, unitId: 174747 }]) expect((await requestCollegeDiscovery(input)).ok).toBe(false);
    for (const input of [{ ...settings, dailyLimit: 11 }, { ...settings, scheduleUtc: "24:00" },
      { ...settings, dailyLimit: -1 }]) expect((await updateDiscoverySettings(input)).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("binds the actor and firm on each request and fails closed on RPC denials", async () => {
    expect((await requestCollegeDiscovery(college)).ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith("request_college_discovery", {
      p_firm: "firm", p_actor: "owner", p_scorecard_id: 139658, p_feed: "rankings",
    });
    expect((await updateDiscoverySettings(settings)).ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith("save_college_discovery_config", {
      p_firm: "firm", p_actor: "owner", p_feed: "general", p_daily_limit: 4, p_schedule_utc: "05:48",
    });
    rpc.mockResolvedValue({ error: { code: "42501" } });
    expect((await requestCollegeDiscovery(college)).ok).toBe(false);
    expect((await updateDiscoverySettings(settings)).ok).toBe(false);
    expect(revalidatePath).toHaveBeenCalledTimes(2);
  });

  it.each(["student", "parent_guardian", "counselor", "tutor"])("blocks controls for %s", async (role) => {
    resolveUserAndFirm.mockResolvedValue({ role });
    expect((await requestCollegeDiscovery(college)).ok).toBe(false);
    expect((await updateDiscoverySettings(settings)).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});
