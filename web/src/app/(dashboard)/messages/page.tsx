import {
  getTaskHelpDraft,
  getConversations,
  getFirmTimezone,
  getStudentsForSelect,
  getStaffForSelect,
  CONVERSATIONS_WINDOW,
} from "@/lib/db/queries";
import { MessagesClient } from "./messages-client";

interface Props {
  searchParams: Promise<{ c?: string; task?: string }>;
}

export default async function MessagesPage({ searchParams }: Props) {
  const { c, task } = await searchParams;
  const [conversations, students, staff, timezone, draft] = await Promise.all([
    getConversations(),
    getStudentsForSelect(),
    getStaffForSelect(),
    getFirmTimezone(),
    getTaskHelpDraft(task),
  ]);

  return (
    <MessagesClient
      conversations={conversations}
      timezone={timezone ?? "America/New_York"}
      initialMessage={draft}
      students={students}
      staff={staff}
      capped={conversations.length >= CONVERSATIONS_WINDOW}
      initialConversationId={c ?? null}
    />
  );
}
