import { describe, expect, it } from "vitest";
import {
  aboutLabel,
  conversationPeople,
  conversationTitle,
  groupThread,
  isAttachmentCaption,
  listTime,
  matchesConversation,
  messagePreview,
  type ConversationRow,
  type ThreadMessage,
} from "@/lib/messages/threads";

const NOW = Date.parse("2026-12-23T15:00:00Z"); // 10:00 in New York
const ZONE = "America/New_York";

function message(id: string, sentAt: string, over: Partial<ThreadMessage> = {}): ThreadMessage {
  return { id, body: id, sent_at: sentAt, sender_id: "dana", sender_name: "Dana Reyes", is_mine: false, ...over };
}
function row(over: Partial<ConversationRow> = {}): ConversationRow {
  return { id: "c", subject: null, people: ["Dana Reyes"], latest: null, unreadCount: 0, ...over };
}

describe("groupThread", () => {
  it("splits days on the given calendar, not in UTC", () => {
    const days = groupThread([
      message("last-year", "2025-12-22T15:00:00Z"),
      message("older", "2026-12-18T15:00:00Z"),
      message("late", "2026-12-23T03:00:00Z"), // Dec 22, 10 pm
      message("today", "2026-12-23T14:00:00Z"),
    ], ZONE, NOW);
    expect(days.map((d) => [d.day, d.label])).toEqual([
      ["2025-12-22", "Monday, December 22, 2025"],
      ["2026-12-18", "Friday, December 18"],
      ["2026-12-22", "Yesterday"],
      ["2026-12-23", "Today"],
    ]);
  });

  it("joins one sender's messages until they pause or someone replies", () => {
    const [day] = groupThread([
      message("a", "2026-12-23T14:00:00Z"),
      message("b", "2026-12-23T14:05:00Z"),
      message("reply", "2026-12-23T14:06:00Z", { sender_id: "sam", is_mine: true }),
      message("c", "2026-12-23T14:07:00Z"),
      message("d", "2026-12-23T14:40:00Z"),
    ], ZONE, NOW);
    expect(day.runs.map((r) => [r.time, r.isMine, r.messages.map((m) => m.id)])).toEqual([
      ["9:00 AM", false, ["a", "b"]],
      ["9:06 AM", true, ["reply"]],
      ["9:07 AM", false, ["c"]],
      ["9:40 AM", false, ["d"]],
    ]);
  });
});

describe("conversation rows", () => {
  it("tells a parent which children a conversation is about", () => {
    expect(aboutLabel(["Sam"])).toBe("About Sam");
    expect(aboutLabel(["Ada", "Leo", "Sam"])).toBe("About Ada, Leo and Sam");
    expect(aboutLabel([])).toBe("About the whole family");
    expect(matchesConversation(row({ about: "About Sam" }), "sam")).toBe(true);
  });

  it("shows a clock time today and the day before that", () => {
    expect(listTime("2026-12-23T14:00:00Z", ZONE, NOW)).toBe("9:00 AM");
    expect(listTime("2026-12-23T03:00:00Z", ZONE, NOW)).toBe("Yesterday");
    expect(listTime("2026-12-18T15:00:00Z", ZONE, NOW)).toBe("Dec 18");
    expect(listTime("2025-12-22T15:00:00Z", ZONE, NOW)).toBe("Dec 22, 2025");
  });

  it("titles by student for staff and by the other people in the portals", () => {
    const staff = row({ subject: "Sam Fox", people: ["Sam Fox", "Pat Fox"] });
    expect([conversationTitle(staff), conversationPeople(staff)]).toEqual(["Sam Fox", "With Sam Fox, Pat Fox"]);
    expect(conversationPeople(row({ subject: "Sam Fox", people: ["Sam Fox"] }))).toBeNull();
    expect([conversationTitle(row()), conversationPeople(row())]).toEqual(["Dana Reyes", null]);
    expect(conversationTitle(row({ people: [] }))).toBe("Conversation");
  });

  it("previews and searches the words, not the task address", () => {
    const body = 'I have a question about "Essay".\nTask: /task/0b6f7c1e-1111-4222-8333-444455556666\n\nIs it due?';
    expect(messagePreview(body)).toBe('I have a question about "Essay". Is it due?');
    const latest = { body, senderName: "Sam", isMine: false, sentAt: "2026-12-23T14:00:00Z" };
    expect(matchesConversation(row({ latest }), "is it DUE")).toBe(true);
    expect(matchesConversation(row({ latest }), "0b6f7c1e")).toBe(false);
    expect(matchesConversation(row(), " reyes ")).toBe(true);
  });

  it("recognizes a file sent without a caption", () => {
    const attachments = [{ id: "d", title: "scores.pdf" }];
    expect(isAttachmentCaption(message("m", "2026-12-23T14:00:00Z", { body: "📎 scores.pdf", attachments }))).toBe(true);
    expect(isAttachmentCaption(message("m", "2026-12-23T14:00:00Z", { body: "Here you go", attachments }))).toBe(false);
  });
});
