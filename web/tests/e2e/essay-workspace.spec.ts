import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { signInAs } from "./helpers/clerk";
import { e2eEnv } from "./helpers/env";

/**
 * Student essay workspace: the essay list, the writing view, feedback threads
 * and the review lifecycle as the student, the counselor and a parent see them.
 *
 * Runs against the preserved local review identities (docs/E2E.md, "UX5–UX6
 * integrated local acceptance"). Every row it creates carries a run-unique
 * title prefix and is removed afterwards.
 */
const firm = "a0000000-0000-4000-8000-000000000001";
const sam = "a0000000-0000-4000-8000-000000000041";
const samUser = "a0000000-0000-4000-8000-000000000015";
const counselorUser = "a0000000-0000-4000-8000-000000000012";
const prefix = `EW ${randomUUID().slice(0, 8)}`;
const draftEssay = randomUUID(), revisionEssay = randomUUID(), finalEssay = randomUUID(), comment = randomUUID();
const original = "My debate partner and I disagreed about almost everything. I did not change my mind that week. But I started noticing who was on their phone and why.";
const earlier = "I have always loved fixing things.";
const revised = "The radio had not made a sound since 1987. It still works, and I still know why.";
const approved = "When the library cut its weekend hours, the tutoring program almost ended with them.";
let db: SupabaseClient;

/**
 * Clerk's development session can read as signed out for one navigation
 * (helpers/clerk.ts). Navigate, and repeat once if the app bounced the request.
 */
async function open(page: Page, path: string) {
  await page.goto(path);
  if (new URL(page.url()).pathname !== path) await page.goto(path);
}

const status = async (id: string) => (await db.from("essay_drafts").select("status").eq("firm_id", firm).eq("id", id).single()).data?.status;

test.describe.serial("Student essay workspace", () => {
  test.skip(!e2eEnv() || process.env.E2E_UX_REVIEW !== "1", "Requires preserved local review identities");

  test.beforeAll(async () => {
    expect(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
    expect(new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
    db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const essay = (id: string, title: string, essayStatus: string, body: string, version: number, visibility = "student") => ({
      id, firm_id: firm, student_id: sam, essay_type: "common_app", title: `${prefix} ${title}`, prompt_text: "Recount a time when you faced a challenge.",
      body, word_count_target: 650, word_count_limit: 650, status: essayStatus, visibility_scope: visibility, current_version_number: version,
      created_by_user_id: counselorUser, updated_by_user_id: counselorUser,
    });
    expect((await db.from("essay_drafts").insert([
      essay(draftEssay, "draft", "draft", original, 1),
      essay(revisionEssay, "revision", "revision_requested", revised, 2, "family"),
      essay(finalEssay, "final", "approved", approved, 1),
    ])).error).toBeNull();
    expect((await db.from("essay_draft_versions").insert([
      { essay_draft_id: draftEssay, version_number: 1, body: original, created_by_user_id: samUser },
      { essay_draft_id: revisionEssay, version_number: 1, body: earlier, created_by_user_id: samUser },
      { essay_draft_id: revisionEssay, version_number: 2, body: revised, created_by_user_id: samUser },
      { essay_draft_id: finalEssay, version_number: 1, body: approved, created_by_user_id: samUser },
    ])).error).toBeNull();
    expect((await db.from("essay_feedback").insert({
      id: comment, firm_id: firm, essay_draft_id: revisionEssay, version_number: 2, author_user_id: counselorUser,
      body: `${prefix} keep this opening.`, quoted_text: "The radio had not made a sound since 1987.", anchor_start: 0, anchor_end: 42,
    })).error).toBeNull();
  });

  test.afterAll(async () => {
    if (!db) return;
    // Versions, feedback and replies cascade with their essay.
    expect((await db.from("essay_drafts").delete().eq("firm_id", firm).in("id", [draftEssay, revisionEssay, finalEssay])).error).toBeNull();
  });

  test("the list puts the requested revision first and says what is waiting", async ({ page }) => {
    await signInAs(page, "cw-ux-student+clerk_test@example.com", "/student-essays");
    const needs = page.getByRole("region", { name: /^Needs your revision/ });
    // Other essays may share the group; look only at this run's card.
    const card = needs.getByRole("listitem").filter({ has: page.getByRole("link", { name: `${prefix} revision`, exact: true }) });
    await expect(card.getByText("1 comment waiting on you", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: /^In progress/ }).getByRole("link", { name: `${prefix} draft`, exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: /^Finished/ }).getByRole("link", { name: `${prefix} final`, exact: true })).toBeVisible();
    // One type label per card, not "Common App · Common App".
    await expect(page.getByText("Common App · Common App")).toHaveCount(0);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
    await open(page, "/student-dashboard");
    await expect(page.getByRole("list", { name: "Essays that need you" }).getByRole("link", { name: `${prefix} revision`, exact: true })).toBeVisible();
  });

  test("a student comments on unsaved writing, opens a quoted passage and replies", async ({ page }) => {
    await signInAs(page, "cw-ux-student+clerk_test@example.com", `/student-essays/${draftEssay}`);
    const draft = page.getByPlaceholder("Start writing...");
    await draft.fill(`${original} Three weeks later she asked me to help draft a proposal.`);
    await expect(page.getByRole("status").filter({ hasText: "Unsaved changes" })).toBeVisible();
    await draft.evaluate((el: HTMLTextAreaElement) => { const start = el.value.indexOf("I did not change my mind"); el.focus(); el.setSelectionRange(start, start + 35); });
    await page.getByRole("button", { name: "Quote selection", exact: true }).click();
    await page.getByLabel("Feedback comment", { exact: true }).fill(`${prefix} is this the turning point?`);
    // One click saves the version the comment refers to and posts it.
    await page.getByRole("button", { name: "Save and comment", exact: true }).click();
    const thread = page.getByRole("listitem").filter({ hasText: `${prefix} is this the turning point?` });
    await expect(thread).toBeVisible();
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
    const posted = await db.from("essay_feedback").select("version_number,quoted_text").eq("firm_id", firm).eq("essay_draft_id", draftEssay).single();
    expect(posted.data).toMatchObject({ version_number: 2, quoted_text: "I did not change my mind that week." });
    await thread.getByRole("button", { name: /Show in draft/ }).click();
    expect(await draft.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe("I did not change my mind that week.");

    await open(page, `/student-essays/${revisionEssay}`);
    await expect(page.getByText("Your counselor asked for changes.", { exact: true })).toBeVisible();
    const counselorThread = page.locator(`#feedback-${comment}`);
    await counselorThread.getByRole("button", { name: "Reply", exact: true }).click();
    await counselorThread.getByLabel("Reply to Carl Counselman").fill(`${prefix} I kept it and cut the second sentence.`);
    await counselorThread.getByRole("button", { name: "Post reply", exact: true }).click();
    await expect(counselorThread.getByRole("list", { name: "Replies" })).toContainText("cut the second sentence");
    // The thread now waits on the counselor, so the list stops counting it.
    await open(page, "/student-essays");
    const card = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: `${prefix} revision`, exact: true }) });
    await expect(card).toBeVisible();
    await expect(card.getByText(/waiting on you/)).toHaveCount(0);
  });

  test("a dialog opened from the side panel covers the page and stays usable", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, "cw-ux-student+clerk_test@example.com", `/student-essays/${revisionEssay}`);
    await page.getByRole("button", { name: "Start outline", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("What should this essay reveal?", { exact: true }).fill(`${prefix} patience with a broken radio.`);
    // The side panel stays in view while the draft scrolls. A dialog opened
    // from it must still sit above the sidebar and the draft's bottom bar.
    await expect(page.getByRole("complementary", { name: "Main navigation" }).getByRole("link", { name: "Dashboard", exact: true }).click({ trial: true, timeout: 1500 })).rejects.toThrow();
    await dialog.getByRole("button", { name: "Save outline", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Essay outline", exact: true })).toContainText("patience with a broken radio");
  });

  test("a saved version can be restored into the editor without changing history", async ({ page }) => {
    await signInAs(page, "cw-ux-student+clerk_test@example.com", `/student-essays/${revisionEssay}`);
    await expect(page.getByLabel("Later saved version", { exact: true })).toContainText("Version 2");
    await page.getByRole("button", { name: "Restore version 1 to the editor", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Restore text", exact: true }).click();
    await expect(page.getByPlaceholder("Start writing...")).toHaveValue(earlier);
    await expect(page.getByRole("status").filter({ hasText: "Unsaved changes" })).toBeVisible();
    expect((await db.from("essay_drafts").select("body").eq("firm_id", firm).eq("id", revisionEssay).single()).data?.body).toBe(revised);
  });

  test("submitting locks the essay, and the student's own edit returns it to Draft", async ({ page }) => {
    await signInAs(page, "cw-ux-student+clerk_test@example.com", `/student-essays/${draftEssay}`);
    await page.getByRole("button", { name: "Submit for review", exact: true }).click();
    await expect(page.getByText("With your counselor", { exact: true })).toBeVisible();
    // The writing card's stage track follows the status.
    await expect(page.getByRole("img", { name: "Step 2 of 4: With your counselor", exact: true })).toBeVisible();
    await expect(page.getByText("Submitted for review.", { exact: true })).toBeVisible();
    await expect(page.getByPlaceholder("Start writing...")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Submit for review", exact: true })).toHaveCount(0);
    expect(await status(draftEssay)).toBe("in_review");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.getByRole("button", { name: "Edit essay", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Edit essay", exact: true }).click();
    const draft = page.getByPlaceholder("Start writing...");
    await draft.fill(`${original} A sentence added after submitting.`);
    await page.getByRole("button", { name: "Save Draft", exact: true }).click();
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
    await expect(page.getByText("Not submitted yet.", { exact: true })).toBeVisible();
    await expect(page.getByText("Revision requested", { exact: true })).toHaveCount(0);
    expect(await status(draftEssay)).toBe("draft");
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  });

  test("an empty essay cannot be submitted and a finished essay can be copied", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await signInAs(page, "cw-ux-student+clerk_test@example.com", `/student-essays/${draftEssay}`);
    const draft = page.getByPlaceholder("Start writing...");
    const saved = await draft.inputValue();
    await draft.fill("");
    await expect(page.getByRole("button", { name: "Submit for review", exact: true })).toBeDisabled();
    // Put the saved text back so leaving the page has nothing unsaved to warn about.
    await draft.fill(saved);
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

    await open(page, `/student-essays/${finalEssay}`);
    await expect(page.getByText(/finalized by your counselor/i)).toBeVisible();
    // A finished essay with no plan offers no planning tools.
    await expect(page.getByRole("button", { name: "AI essay planning", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Start outline", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Copy essay text", exact: true }).click();
    await expect(page.getByRole("button", { name: "Copied", exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(approved);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  });

  test("a plan added after approval can still be reviewed and outlined by the student", async ({ page, browser }) => {
    // The golden path does this on a final essay (steps 12a and 12b): planning
    // tools return as soon as there is a plan to work with.
    const staff = await browser.newContext(), counselor = await staff.newPage();
    try {
      await signInAs(counselor, "cw-ux-counselor+clerk_test@example.com", `/students/${sam}/essays/planning?essay=${finalEssay}`);
      await counselor.locator(`#planning-${finalEssay}`).getByRole("button", { name: "Plan response", exact: true }).click();
      const plan = counselor.getByRole("dialog");
      await plan.getByLabel("Response approach").selectOption("research");
      await plan.getByLabel("What will this response show?").fill(`${prefix} how the tutoring room stayed open.`);
      await plan.getByRole("button", { name: "Save plan", exact: true }).click();
      await expect(plan).toHaveCount(0);
    } finally {
      await staff.close();
    }
    await signInAs(page, "cw-ux-student+clerk_test@example.com", `/student-essays/planning?essay=${finalEssay}`);
    const own = page.locator(`#planning-${finalEssay}`);
    await expect(own.getByRole("button", { name: "AI essay planning", exact: true })).toHaveCount(0);
    await own.getByRole("button", { name: "Edit plan", exact: true }).click();
    await page.getByLabel("Plan review", { exact: true }).selectOption("confirmed");
    await page.getByRole("dialog").getByRole("button", { name: "Save plan", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(own).toContainText("Plan reviewed");

    await open(page, `/student-essays/${finalEssay}`);
    await expect(page.getByRole("region", { name: "Writing plan", exact: true })).toContainText("how the tutoring room stayed open");
    await page.getByRole("button", { name: "Start outline", exact: true }).click();
    const outline = page.getByRole("dialog");
    await outline.getByRole("button", { name: "Use three-part starter", exact: true }).click();
    await outline.getByRole("button", { name: "Save outline", exact: true }).click();
    await expect(outline).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Essay outline", exact: true })).toContainText("Opening");
    await expect(page.getByText(/finalized by your counselor/i)).toBeVisible();
  });

  test("the counselor reads the reply, answers it, and sees the withdrawn submission explained", async ({ page }) => {
    await signInAs(page, "cw-ux-counselor+clerk_test@example.com", `/essays/${revisionEssay}`);
    const thread = page.locator(`#feedback-${comment}`);
    await expect(thread.getByRole("list", { name: "Replies" })).toContainText("cut the second sentence");
    await thread.getByRole("button", { name: "Reply", exact: true }).click();
    await thread.getByLabel("Reply to Carl Counselman").fill(`${prefix} good, that reads cleaner.`);
    await thread.getByRole("button", { name: "Post reply", exact: true }).click();
    await expect(thread.getByRole("list", { name: "Replies" })).toContainText("reads cleaner");
    // Resolving the comment resolves its replies with it.
    await thread.getByRole("button", { name: "Mark resolved", exact: true }).click();
    await expect.poll(async () => (await db.from("essay_feedback").select("id").eq("firm_id", firm).eq("essay_draft_id", revisionEssay).is("resolved_at", null)).data?.length).toBe(0);

    await open(page, `/essays/${draftEssay}`);
    await expect(page.getByText(/The draft changed after version \d+ was submitted/)).toBeVisible();
  });

  test("a parent reads the shared essay without the feedback thread", async ({ page }) => {
    await signInAs(page, "cw-ux-parent+clerk_test@example.com", `/family-essays/${revisionEssay}`);
    await expect(page.getByText(revised, { exact: true })).toBeVisible();
    const html = await page.content();
    expect(html).not.toContain("keep this opening");
    expect(html).not.toContain("cut the second sentence");
    expect(html).not.toContain("reads cleaner");
    await open(page, `/family-essays/${draftEssay}`);
    await expect(page.getByText(original)).toHaveCount(0);
  });
});
