import { beforeEach, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { MEETING_SUMMARY_POLISH_LIMIT, MEETING_SUMMARY_TONES } from "@/lib/constants/meetings";
import { polishMeetingSummary } from "@/lib/actions/meeting-summary";

const mock = vi.hoisted(() => ({ actor: vi.fn(), from: vi.fn(), generate: vi.fn(), usage: vi.fn() }));
vi.mock("@/lib/auth/resolve", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/auth/resolve")>(), resolveUserAndFirm: mock.actor,
}));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({ from: mock.from }) }));
vi.mock("@/lib/ai/client", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/ai/client")>(),
  getAnthropicClient: () => ({ messages: { parse: mock.generate } }),
}));

const meetingId = "dd98d818-806b-4fca-a2a2-f2a1442263cd";
const counselor = { firmId: "firm-a", dbUserId: "counselor-a", role: "counselor" };
const notes = "PS intro rev by Fri? AB to confirm.";
const input = { meetingId, notes, tone: "Direct" } as const;
const summary = "A revision to the personal statement introduction by Friday was discussed. AB will confirm.";
const response = { parsed_output: { summary }, stop_reason: "end_turn", usage: { input_tokens: 50, output_tokens: 20 } };

beforeEach(() => {
  vi.resetAllMocks();
  mock.actor.mockResolvedValue(counselor);
  mock.generate.mockResolvedValue(response);
  mock.usage.mockResolvedValue({ error: null });
  const rows: Record<string, Record<string, string>[]> = {
    meetings: [{ id: meetingId, firm_id: counselor.firmId, student_id: "student-a" }],
    student_staff_assignments: [{ firm_id: counselor.firmId, user_id: counselor.dbUserId, student_id: "student-a" }],
  };
  mock.from.mockImplementation((table: string) => {
    if (table === "ai_usage_events") return { insert: mock.usage };
    let matches = [...rows[table]];
    const query = {
      select: () => query,
      eq: (key: string, value: string) => {
        matches = matches.filter(row => row[key] === value);
        return query;
      },
      limit: () => query,
      maybeSingle: () => ({ data: matches[0] ?? null, error: null }),
    };
    return query;
  });
});

it.each(MEETING_SUMMARY_TONES)("sends only the notes and %s tone and returns a draft", async tone => {
  expect(await polishMeetingSummary({ ...input, tone })).toEqual({ summary });
  const request = mock.generate.mock.calls[0][0];
  expect(JSON.parse(request.messages[0].content)).toEqual({ notes, tone });
  expect(mock.usage).toHaveBeenCalledWith(expect.objectContaining({
    firm_id: counselor.firmId, created_by_user_id: counselor.dbUserId, feature: "meeting_summary_polish",
  }));
  expect(JSON.stringify(mock.usage.mock.calls)).not.toContain(notes);
  expect(JSON.stringify(mock.usage.mock.calls)).not.toContain(summary);
});

it("accepts a complete structured response through the configured SDK", async () => {
  const client = new Anthropic({
    apiKey: "unit-test",
    fetch: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      expect(body.output_config.format.schema.required).toContain("summary");
      expect(JSON.parse(body.messages[0].content)).toEqual({ notes, tone: "Direct" });
      return Response.json({
        id: "msg_test", type: "message", role: "assistant", model: body.model,
        content: [{ type: "text", text: JSON.stringify({ summary }) }],
        stop_reason: "end_turn", stop_sequence: null, usage: response.usage,
      });
    },
  });
  mock.generate.mockImplementation(client.messages.parse.bind(client.messages));
  expect(await polishMeetingSummary(input)).toEqual({ summary });
});

it.each([
  null, { ...counselor, role: "student" }, { ...counselor, role: "parent_guardian" },
  { ...counselor, role: "read_only_staff" }, { ...counselor, dbUserId: "unassigned" },
  { ...counselor, role: "firm_owner", firmId: "firm-b" },
])("requires a writable staff role and access to this meeting", async actor => {
  mock.actor.mockResolvedValue(actor);
  expect(await polishMeetingSummary(input)).toHaveProperty("error");
  expect(mock.generate).not.toHaveBeenCalled();
});

it.each([
  { notes: "   " }, { notes: "x".repeat(MEETING_SUMMARY_POLISH_LIMIT + 1) }, { meetingId: "missing" },
  { tone: "Unknown" as typeof input.tone },
])("rejects invalid input before generation", async change => {
  expect(await polishMeetingSummary({ ...input, ...change })).toHaveProperty("error");
  expect(mock.generate).not.toHaveBeenCalled();
});

it.each([
  { ...response, stop_reason: "max_tokens" }, { ...response, parsed_output: null },
  { ...response, parsed_output: { summary: "   " } },
])("suppresses incomplete or empty output", async result => {
  mock.generate.mockResolvedValue(result);
  expect(await polishMeetingSummary(input)).toHaveProperty("error");
});

it("keeps provider errors free of private text", async () => {
  mock.generate.mockRejectedValue(new Error(notes));
  const result = await polishMeetingSummary(input);
  expect(result).toHaveProperty("error");
  expect(JSON.stringify(result)).not.toContain(notes);
});
