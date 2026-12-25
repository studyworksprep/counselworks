import { createClient } from "@supabase/supabase-js";
import { test, expect } from "@playwright/test";
import { ensureClerkUser, signInAs } from "./helpers/clerk";
import { e2eEnv } from "./helpers/env";

const env = e2eEnv();
// Gate fixture creation itself in the browser-free suite load check.
test.skip(!env || process.env.E2E_DISPOSABLE_SOURCES !== "1",
  "Requires Clerk development identities and the disposable local source catalog");

test("discovery operators can save schedules and request a campus without publishing anything", async ({ page }) => {
  test.setTimeout(100_000);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  expect(new URL(url).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  await ensureClerkUser(env!.ownerEmail, "E2E", "Owner");
  await signInAs(page, env!.ownerEmail, "/college-planning/sources");
  const section = page.locator("details").filter({ has: page.getByRole("form", { name: "Run ranking discovery", includeHidden: true }) }).first();
  await page.locator("summary").filter({ hasText: /Ranking discovery/ }).first().click();
  await section.locator("summary").filter({ hasText: "Discovery settings" }).click();
  const settings = section.getByRole("form", { name: "Ranking discovery settings" });
  await settings.getByLabel("Daily limit").fill("2");
  await settings.getByLabel("Start time (UTC)").fill("07:23");
  await settings.getByRole("button", { name: "Save settings" }).click();
  await expect(section.getByText("Discovery settings saved.")).toBeVisible();
  await page.reload();
  await page.locator("summary").filter({ hasText: /Ranking discovery/ }).first().click();
  await expect(section).toContainText("07:23 UTC");
  await section.getByLabel("College for ranking search").selectOption("139658");
  await section.getByRole("button", { name: "Run now" }).click();
  await expect(section.getByRole("list", { name: "Queued searches" })).toContainText("Emory University");
  const { data: job, error } = await db.from("college_discovery_requests").select("id,status,run_day,slot")
    .eq("feed", "rankings").eq("scorecard_id", 139658).single();
  expect(error).toBeNull();
  expect(job?.status).toBe("pending");
  if (!job) throw new Error("Manual discovery job missing");
  // The local scheduler is disabled. Simulate completion without contacting any
  // provider and verify that the new deployment shows a diagnostic and retry.
  const result = await db.from("college_ranking_runs").insert({
    scorecard_id: 139658, status: "no_facts", slot: job.slot, origin: "manual", run_day: job.run_day,
    pages_checked: 1, finished_at: new Date().toISOString(),
    diagnostics: [{ url: "https://news.emory.edu/", status: "Rejected", extracted: 1, accepted: 0,
      rejections: ["Ambiguous test edition"] }],
  });
  expect(result.error).toBeNull();
  const close = await db.from("college_discovery_requests").update({ status: "done" }).eq("id", job.id);
  expect(close.error).toBeNull();
  await page.reload();
  await page.locator("summary").filter({ hasText: /Ranking discovery/ }).first().click();
  await expect(section.getByRole("list", { name: "Queued searches" })).toHaveCount(0);
  await expect(section).toContainText("Eligible for retry");
  await section.getByText("Page diagnostics", { exact: true }).first().click();
  await expect(section.getByText("Ambiguous test edition")).toBeVisible();
  await expect(section.getByRole("link", { name: /news.emory.edu/ })).toHaveAttribute("href", "https://news.emory.edu/");
  expect((await db.from("college_source_checks").select("source_id").eq("category", "ranking")
    .eq("scorecard_id", 139658)).data).toEqual([]);
});
