import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { firmTodayIso } from "@/lib/tasks/recurrence";

/**
 * The Messages pages (staff, student and family), drawn by
 * components/messages/message-center.tsx. Pure functions over rows the
 * queries already scoped to the viewer; nothing here widens what they see.
 */

/** One conversation in the list. `people` never includes the viewer. */
export interface ConversationRow {
  id: string;
  /** Staff rows: the students or household it is about. Null in the portals. */
  subject: string | null;
  /** Parent rows: which of their children it is about, when that needs saying. */
  about?: string | null;
  people: string[];
  latest: {
    body: string;
    senderName: string;
    isMine: boolean;
    sentAt: string;
  } | null;
  unreadCount: number;
  /** visibility_scope, on staff rows only: who can read the conversation. */
  audience?: string;
}

export interface ThreadMessage {
  id: string;
  body: string;
  sent_at: string;
  sender_id: string;
  sender_name: string;
  is_mine: boolean;
  attachments?: { id: string; title: string }[];
}

const TASK_LINE = /^Task: \/task\/[0-9a-f-]{36}\n?/im;

/** A message without the task address line, which is drawn as a link. */
export function messageText(body: string): string {
  return body.replace(TASK_LINE, "");
}

/** The message on one line, for the conversation list. */
export function messagePreview(body: string): string {
  return messageText(body).replace(/\s+/g, " ").trim();
}

/** A file sent without a caption is stored as its own name; its chip already says it. */
export function isAttachmentCaption(message: ThreadMessage): boolean {
  return (message.attachments ?? []).some((a) => message.body === `📎 ${a.title}`);
}

type StudentName = { first_name: string; last_name: string };

/** The students in a `conversation_students(students(...))` embed, by first name. */
export function conversationStudents(links: unknown): StudentName[] {
  return ((links ?? []) as { students: StudentName | StudentName[] | null }[])
    .flatMap((link) => link.students ?? [])
    .sort((a, b) => a.first_name.localeCompare(b.first_name));
}

/** "Sam", "Sam and Ada", "Sam, Ada and Leo". */
export function joinNames(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** A parent's label for a conversation; no children means the whole family. */
export function aboutLabel(firstNames: string[]): string {
  return firstNames.length > 0 ? `About ${joinNames(firstNames)}` : "About the whole family";
}

export function conversationTitle(row: Pick<ConversationRow, "subject" | "people">): string {
  return row.subject ?? (row.people.join(", ") || "Conversation");
}

/**
 * The people line under a title that names the student instead of them. A
 * student who takes part is listed among several people, since a conversation
 * about them may not include them; alone, the title already says it.
 */
export function conversationPeople(row: Pick<ConversationRow, "subject" | "people">): string | null {
  if (!row.subject || row.people.length === 0) return null;
  if (row.people.length === 1 && row.people[0] === row.subject) return null;
  return `With ${row.people.join(", ")}`;
}

export function matchesConversation(row: ConversationRow, search: string): boolean {
  const term = search.trim().toLowerCase();
  if (!term) return true;
  return [row.subject ?? "", row.about ?? "", ...row.people, messagePreview(row.latest?.body ?? "")].some((text) =>
    text.toLowerCase().includes(term)
  );
}

export function clockTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" })
    .format(new Date(iso))
    // Node and browsers disagree on the space before AM/PM.
    .replace(/\s/g, " ");
}

function dayName(day: string, today: string, pattern: string): string {
  const age = differenceInCalendarDays(parseISO(today), parseISO(day));
  if (age === 0) return "Today";
  if (age === 1) return "Yesterday";
  return format(parseISO(day), day.slice(0, 4) === today.slice(0, 4) ? pattern : `${pattern}, yyyy`);
}

/** When a conversation last moved: a time today, otherwise the day. */
export function listTime(iso: string, timezone: string, nowMs: number): string {
  const label = dayName(firmTodayIso(Date.parse(iso), timezone), firmTodayIso(nowMs, timezone), "MMM d");
  return label === "Today" ? clockTime(iso, timezone) : label;
}

/** Messages from one person this close together share a name and time. */
const RUN_GAP_MS = 10 * 60 * 1000;

export interface MessageRun {
  key: string;
  senderName: string;
  isMine: boolean;
  time: string;
  messages: ThreadMessage[];
}

export interface MessageDay {
  day: string;
  label: string;
  runs: MessageRun[];
}

/** A conversation split by calendar day, then into runs by the same sender. */
export function groupThread(messages: ThreadMessage[], timezone: string, nowMs: number): MessageDay[] {
  const today = firmTodayIso(nowMs, timezone);
  const days: MessageDay[] = [];
  let previous: ThreadMessage | null = null;
  for (const message of messages) {
    const sentMs = Date.parse(message.sent_at);
    const day = firmTodayIso(sentMs, timezone);
    let group = days[days.length - 1];
    if (group?.day !== day) {
      group = { day, label: dayName(day, today, "EEEE, MMMM d"), runs: [] };
      days.push(group);
      previous = null;
    }
    if (
      previous &&
      previous.sender_id === message.sender_id &&
      sentMs - Date.parse(previous.sent_at) < RUN_GAP_MS
    ) {
      group.runs[group.runs.length - 1].messages.push(message);
    } else {
      group.runs.push({
        key: message.id,
        senderName: message.sender_name,
        isMine: message.is_mine,
        time: clockTime(message.sent_at, timezone),
        messages: [message],
      });
    }
    previous = message;
  }
  return days;
}
