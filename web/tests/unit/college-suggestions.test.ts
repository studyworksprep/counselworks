import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { insertStudentCollege } from "@/lib/colleges/add-to-list";
import { canDecideCollegeSuggestions, COLLEGE_SUGGESTION_DECIDER_ROLES } from "@/lib/auth/college-suggestions";
import {
  COLLEGE_SUGGESTION_STATUSES,
  COLLEGE_SUGGESTION_STATUS_LABELS,
  COLLEGE_SUGGESTION_STAFF_LABELS,
  COLLEGE_SUGGESTION_STATUS_TONES,
} from "@/lib/constants/colleges";
import { hasListStageAnswer, LIST_STAGE_KEYS, listStageNotice } from "@/lib/notifications/interview-milestones";

const MIGRATION = readFileSync(
  path.resolve(__dirname, "../../supabase/migrations/00075_student_college_suggestions.sql"),
  "utf8",
);

describe("stage 1 milestone", () => {
  it("covers exactly the stage-1 college-list questions", () => {
    expect(LIST_STAGE_KEYS.has("LIST_SIZE")).toBe(true);
    expect(LIST_STAGE_KEYS.has("LIST_PRIORITIES")).toBe(true);
    expect([...LIST_STAGE_KEYS].every((k) => k.startsWith("LIST_"))).toBe(true);
  });

  it("needs one current answer that says something", () => {
    expect(hasListStageAnswer([])).toBe(false);
    expect(hasListStageAnswer([{ question_key: "LIST_SIZE", template_version: 3, state: "deferred" }])).toBe(false);
    expect(hasListStageAnswer([{ question_key: "LIST_SIZE", template_version: 3, state: "declined" }])).toBe(false);
    // An answer to a stage-2 question does not finish stage 1.
    expect(hasListStageAnswer([{ question_key: "C1", template_version: 4, state: "answered" }])).toBe(false);
    // An answer at an older wording does not count.
    expect(hasListStageAnswer([{ question_key: "LIST_SIZE", template_version: 2, state: "answered" }])).toBe(false);
    expect(hasListStageAnswer([{ question_key: "LIST_SIZE", template_version: 3, state: "unsure" }])).toBe(true);
    expect(hasListStageAnswer([{ question_key: "LIST_PRIORITIES", template_version: 3, state: "answered" }])).toBe(true);
  });

  it("tells the counselor where to look", () => {
    const notice = listStageNotice("s-1", "Steve Sample");
    expect(notice.title).toBe("Steve Sample finished stage 1 of the interview");
    expect(notice.href).toBe("/college-planning/recommend?student_id=s-1");
  });
});

describe("college suggestions", () => {
  it("lets owners, admins and counselors decide, nobody else", () => {
    for (const role of ["firm_owner", "firm_admin", "counselor"]) expect(canDecideCollegeSuggestions(role)).toBe(true);
    for (const role of ["essay_coach", "tutor", "read_only_staff", "student", "parent_guardian"])
      expect(canDecideCollegeSuggestions(role)).toBe(false);
  });

  it("matches the database guard's deciders and statuses", () => {
    expect(MIGRATION).toContain(`r IN (${COLLEGE_SUGGESTION_DECIDER_ROLES.map((r) => `'${r}'`).join(",")})`);
    const values = COLLEGE_SUGGESTION_STATUSES.map((s) => `'${s.value}'`).join(",");
    expect(MIGRATION).toContain(`status IN (${values})`);
  });

  it("labels and tones every status for students and staff", () => {
    for (const { value } of COLLEGE_SUGGESTION_STATUSES) {
      expect(COLLEGE_SUGGESTION_STATUS_LABELS[value]).toBeTruthy();
      expect(COLLEGE_SUGGESTION_STAFF_LABELS[value]).toBeTruthy();
      expect(COLLEGE_SUGGESTION_STATUS_TONES[value]).toBeTruthy();
    }
  });

  it("keeps suggestions away from parents", () => {
    expect(MIGRATION).toMatch(/college_suggestions_read[\s\S]*?public\.is_staff\(\) OR public\.current_member_role\(\)='student'/);
  });
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe("reviewing a specific submission", () => {
  const actor = { dbUserId: "counselor", firmId: "firm", role: "counselor" };
  const input = {
    studentId: "student", collegeId: "college", category: "target", roundType: null, intendedMajor: null,
    suggestion: { id: "suggestion", submittedAt: "2026-12-16T20:46:32.123456+00:00", note: "Great fit." },
  };

  it("submits the reviewed revision and decision together", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "list-row", error: null });
    const db = { rpc } as unknown as SupabaseClient;
    expect(await insertStudentCollege(db, actor, input)).toEqual({ id: "list-row" });
    expect(rpc).toHaveBeenCalledWith("accept_college_suggestion", {
      p_firm: "firm", p_actor: "counselor", p_student: "student", p_suggestion: "suggestion",
      p_submitted_at: input.suggestion.submittedAt, p_category: "target", p_decision_note: "Great fit.",
    });
  });

  it("never falls back to a manual list insert if the student withdrew or resubmitted", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "Suggestion changed" } });
    const from = vi.fn();
    const result = await insertStudentCollege({ rpc, from } as unknown as SupabaseClient, actor, input);
    expect(result.error).toMatch(/reload/i);
    expect(from).not.toHaveBeenCalled();
  });
});
