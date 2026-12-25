"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canManageCollegeDiscovery } from "../auth/authorize";
import { resolveUserAndFirm } from "../auth/resolve";
import { discoveryCampuses, eligibleCampuses } from "../colleges/discovery/targets";
import { discoveryFeeds } from "../colleges/discovery/types";
import { getDb } from "../db/client";

const settings = z.strictObject({
  feed: z.enum(discoveryFeeds),
  dailyLimit: z.number().int().min(0).max(10),
  scheduleUtc: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
});
const request = z.strictObject({
  feed: z.enum(discoveryFeeds),
  unitId: z.number().int().positive(),
});

const denied = { ok: false, message: "Only owners and admins of the designated firm can manage discovery." };
const unavailable = { ok: false, message: "Couldn’t confirm this change. Refresh the page before trying again." };
const path = "/college-planning/sources";

export async function updateDiscoverySettings(input: z.infer<typeof settings>) {
  const parsed = settings.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose a valid UTC time and a daily limit from 0 to 10." };
  const ctx = await resolveUserAndFirm();
  if (!ctx || !canManageCollegeDiscovery(ctx.role)) return denied;
  const { dailyLimit, scheduleUtc, feed } = parsed.data;
  if (dailyLimit && !process.env.ANTHROPIC_API_KEY?.trim()) {
    return { ok: false, message: "The model service must be configured before enabling discovery." };
  }
  const { error } = await getDb().rpc("save_college_discovery_config", {
    p_firm: ctx.firmId, p_actor: ctx.dbUserId, p_feed: feed, p_daily_limit: dailyLimit, p_schedule_utc: scheduleUtc,
  });
  if (error) return error.code === "42501" ? denied : unavailable;
  revalidatePath(path);
  return { ok: true, message: dailyLimit ? "Discovery settings saved." : "Scheduled discovery paused." };
}

export async function requestCollegeDiscovery(input: z.infer<typeof request>) {
  const parsed = request.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose a campus to search." };
  const ctx = await resolveUserAndFirm();
  if (!ctx || !canManageCollegeDiscovery(ctx.role)) return denied;
  const { unitId, feed } = parsed.data;
  const campus = (feed === "general" ? eligibleCampuses : discoveryCampuses).get(unitId);
  if (!campus) return { ok: false, message: "Choose a campus in this search list." };
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return { ok: false, message: "The model service is unavailable." };

  // Queue durably before the next scheduler tick. The browser never supplies
  // a URL, chooses a slot, controls costs, or sends a privileged event.
  const { data, error } = await getDb().rpc("request_college_discovery", {
    p_firm: ctx.firmId, p_actor: ctx.dbUserId, p_feed: feed, p_scorecard_id: unitId,
  });
  if (error?.code === "42501") return denied;
  if (error?.code === "23505") return { ok: false, message: "A manual search for this campus is pending or already ran today." };
  if (error?.code === "P0001") return { ok: false, message: "All three manual searches are used for this UTC day." };
  if (error || !data) return unavailable;
  revalidatePath(path);
  return { ok: true, message: campus.name + " is queued. Searches usually start within a minute." };
}
