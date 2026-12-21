import { beforeEach, describe, expect, it, vi } from "vitest";
const send = vi.hoisted(() => vi.fn<(message: { to: string[]; subject: string; html: string; text: string }) => Promise<{ error: null }>>(async () => ({ error: null })));
vi.mock("resend", () => ({ Resend: class { emails = { send }; } }));
import { sendEssayUpdateEmail } from "@/lib/email";
import { promptQuestionText } from "@/lib/essays/prompt-text";
import { locateQuote, locateQuotes, quoteAtPosition, quoteSegments, segmentForRange } from "@/lib/essays/quotes";
import { countWords, essaysNeedingStudent, groupEssaysByCollege, groupStudentEssays, studentEssayGroup } from "@/lib/essays/student-list";
import { feedbackInputSchema } from "@/lib/essays/drafting";
import { essayNotice, isEssayNoticeStatus, studentCanSeeEssay } from "@/lib/notifications/essay-activity";
import { ESSAY_STATUS_VALUES } from "@/lib/constants/essays";

beforeEach(() => vi.clearAllMocks());

describe("prompt text shown to the writer", () => {
  const source = "https://uadmissions.georgetown.edu/apply/";
  it("shows only the question for a library assignment", () => {
    const stored = `Prompt summary — check the official wording before writing.\n\nDescribe an encounter with a different view.\n\nEntry year: 2027\nOfficial source: ${source}`;
    expect(promptQuestionText(stored)).toBe("Describe an encounter with a different view.");
    expect(promptQuestionText(`Why this college?\n\nEntry year: 2028\nCharacter limit: 1200\nOfficial source: ${source}`)).toBe("Why this college?");
  });
  it("leaves every other prompt exactly as written", () => {
    const custom = "Describe a challenge.\n\nEntry year: tell us about your first year.";
    expect(promptQuestionText(custom)).toBe(custom);
    // The summary note is removed only together with the source footer it belongs to.
    const noted = "Prompt summary — check the official wording before writing.\n\nA counselor's own summary.";
    expect(promptQuestionText(noted)).toBe(noted);
    expect(promptQuestionText(null)).toBe("");
  });
});

describe("the student's essay list", () => {
  const essay = (id: string, status: string, updated_at: string, open_comment_count = 0) => ({ id, status, updated_at, open_comment_count });
  it("covers every status in the shared enum and never hides an unknown one", () => {
    for (const status of ESSAY_STATUS_VALUES) expect(["needs_you", "in_progress", "with_counselor", "finished"]).toContain(studentEssayGroup(status));
    expect(studentEssayGroup("something_new")).toBe("in_progress");
  });
  it("orders what needs the student first and newest first within a group", () => {
    const groups = groupStudentEssays([
      essay("a", "approved", "2026-12-01"), essay("b", "draft", "2026-12-02"), essay("c", "revision_requested", "2026-11-01"),
      essay("d", "draft", "2026-12-04"), essay("e", "in_review", "2026-12-03"), essay("f", "final", "2026-12-05"),
    ]);
    expect(groups.map((g) => [g.key, g.essays.map((e) => e.id)])).toEqual([
      ["needs_you", ["c"]], ["in_progress", ["d", "b"]], ["with_counselor", ["e"]], ["finished", ["f", "a"]],
    ]);
    expect(groupStudentEssays([essay("a", "draft", "2026-12-01")]).map((g) => g.key)).toEqual(["in_progress"]);
  });
  it("groups the same essays by college: general first, then by name, open work on top", () => {
    const at = (id: string, status: string, college: string | null, name: string | null, updated_at = "2026-12-01") =>
      ({ id, status, updated_at, student_college_id: college, college_name: name });
    const groups = groupEssaysByCollege([
      at("t1", "final", "c-tufts", "Tufts University"), at("b1", "draft", "c-brown", "Brown University"),
      at("g1", "in_review", null, null), at("t2", "revision_requested", "c-tufts", "Tufts University"),
      at("t3", "draft", "c-tufts", "Tufts University", "2026-12-05"), at("x1", "approved", "c-x", null),
    ]);
    expect(groups.map((g) => [g.name, g.id, g.finished, g.essays.map((e) => e.id)])).toEqual([
      ["General essays", null, 0, ["g1"]],
      ["Brown University", "c-brown", 0, ["b1"]],
      ["College", "c-x", 1, ["x1"]],
      ["Tufts University", "c-tufts", 1, ["t2", "t3", "t1"]],
    ]);
  });
  it("lists a requested revision or a waiting comment, but not finished essays", () => {
    const needing = essaysNeedingStudent([
      essay("a", "draft", "2026-12-05", 2), essay("b", "revision_requested", "2026-12-01"), essay("c", "approved", "2026-12-06", 1),
      essay("d", "in_review", "2026-12-04", 1), essay("e", "draft", "2026-12-07"),
    ]);
    expect(needing.map((e) => e.id)).toEqual(["b", "a", "d"]);
  });
  it("counts words the same way for empty and spaced text", () => {
    expect(countWords("")).toBe(0);
    expect(countWords(null)).toBe(0);
    expect(countWords("  one\n\ntwo   three ")).toBe(3);
  });
});

describe("quoted feedback in the working draft", () => {
  const comment = (id: string, quoted_text: string | null, anchor_start: number | null = null, anchor_end: number | null = null) => ({ id, quoted_text, anchor_start, anchor_end });
  const body = "The radio was silent. He asked questions. The radio was silent.";
  it("keeps the recorded position while the text there still matches", () => {
    expect(locateQuote(body, comment("a", "The radio was silent.", 42, 63))).toEqual({ id: "a", start: 42, end: 63 });
  });
  it("falls back to the first occurrence after the text has moved", () => {
    expect(locateQuote(`New opening. ${body}`, comment("a", "He asked questions.", 22, 41))).toEqual({ id: "a", start: 35, end: 54 });
  });
  it("reports a rewritten passage as missing instead of guessing", () => {
    expect(locateQuote(body, comment("a", "He never asked.", 22, 37))).toBeNull();
    expect(locateQuote(body, comment("a", null))).toBeNull();
    expect([...locateQuotes(body, [comment("a", "He never asked."), comment("b", "He asked questions.")]).keys()]).toEqual(["b"]);
  });
  it("draws non-overlapping highlights that rebuild the exact text", () => {
    const ranges = locateQuotes(body, [comment("a", "radio was silent. He", 4, 24), comment("b", "He asked questions.", 22, 41), comment("c", "The radio was silent.", 42, 63)]);
    const segments = quoteSegments(body, ranges.values());
    expect(segments.map((s) => s.text).join("")).toBe(body);
    expect(segments.filter((s) => s.id).map((s) => s.id)).toEqual(["a", "c"]);
    // The overlapped comment still opens the highlight that covers its start.
    expect(segmentForRange(segments, ranges.get("b")!)?.id).toBe("a");
    expect(quoteAtPosition(segments, 10)).toBe("a");
    expect(quoteAtPosition(segments, 30)).toBeNull();
  });
  it("handles an empty draft and no comments", () => {
    expect(quoteSegments("", [])).toEqual([]);
    expect(quoteSegments("Only text", [])).toEqual([{ text: "Only text", start: 0, end: 9 }]);
  });
});

describe("replies", () => {
  it("accepts a reply that names its comment and rejects a malformed id", () => {
    expect(feedbackInputSchema.safeParse({ versionNumber: 2, body: "Thanks", parentId: "a0000000-0000-4000-8000-000000000001" }).success).toBe(true);
    expect(feedbackInputSchema.safeParse({ versionNumber: 2, body: "Thanks", parentId: "not-an-id" }).success).toBe(false);
  });
});

describe("essay notices", () => {
  const base = { essayId: "e1", essayTitle: "Personal statement", actorName: "Carl Counselman" };
  it("links each side to its own essay page and comment", () => {
    const toStudent = essayNotice({ ...base, recipient: "student", activity: { kind: "comment", feedbackId: "f1", isReply: false, text: "Show   one\nmoment." } });
    expect(toStudent).toEqual({ kind: "essay_feedback", title: "Carl Counselman commented on “Personal statement”", body: "Show one moment.", href: "/student-essays/e1#feedback-f1" });
    const toStaff = essayNotice({ ...base, actorName: "Sam Studentson", recipient: "staff", activity: { kind: "comment", feedbackId: "f2", isReply: true, text: "x".repeat(200) } });
    expect(toStaff.title).toBe("Sam Studentson replied on “Personal statement”");
    expect(toStaff.href).toBe("/essays/e1#feedback-f2");
    expect(toStaff.body).toHaveLength(141);
  });
  it("words each review decision for the student", () => {
    expect(essayNotice({ ...base, recipient: "student", activity: { kind: "status", status: "revision_requested" } })).toMatchObject({ kind: "essay_status", title: "Changes requested on “Personal statement”", href: "/student-essays/e1" });
    expect(essayNotice({ ...base, recipient: "student", activity: { kind: "status", status: "approved" } }).title).toBe("“Personal statement” was approved");
    expect(essayNotice({ ...base, recipient: "student", activity: { kind: "status", status: "final" } }).title).toBe("“Personal statement” is final");
  });
  it("announces only review decisions and only essays shared with the student", () => {
    expect(["revision_requested", "approved", "final"].every(isEssayNoticeStatus)).toBe(true);
    expect(["draft", "in_review", "unknown"].some(isEssayNoticeStatus)).toBe(false);
    expect(["student", "family", "firm"].every(studentCanSeeEssay)).toBe(true);
    expect(studentCanSeeEssay("staff")).toBe(false);
  });
});

describe("essay update email", () => {
  it("escapes the comment and links to the essay", async () => {
    await sendEssayUpdateEmail({ email: "sam@example.com", recipientFirstName: "Sam", firmName: "Alpha <Firm>", heading: 'Carl commented on “My <b>essay</b>”', detail: '<script>alert(1)</script> & more', portalPath: "/student-essays/e1#feedback-f1" });
    const message = send.mock.calls[0]![0];
    expect(message.to).toEqual(["sam@example.com"]);
    expect(message.html).toContain("&lt;script&gt;");
    expect(message.html).not.toContain("<script>");
    expect(message.html).not.toContain("<b>essay</b>");
    expect(message.html).toContain("/student-essays/e1#feedback-f1");
    expect(message.text).toContain("Open the essay: ");
    expect(message.subject).toContain("Alpha <Firm>");
  });
});
