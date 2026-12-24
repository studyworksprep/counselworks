import { PortalMessages } from "@/components/portal/portal-messages";
import {
  getFamilyMessageOptions,
  getFirmTimezone,
  getParentConversations,
  getTaskHelpDraft,
  getTaskHelpStudent,
} from "@/lib/db/queries";

export default async function FamilyMessagesPage({ searchParams }: { searchParams: Promise<{ task?: string }> }) {
  const { task } = await searchParams;
  const [draft, subject, conversations, family, timezone] = await Promise.all([
    getTaskHelpDraft(task),
    getTaskHelpStudent(task),
    getParentConversations(),
    getFamilyMessageOptions(),
    getFirmTimezone(),
  ]);

  return (
    <PortalMessages
      conversations={conversations}
      timezone={timezone ?? "America/New_York"}
      initialMessage={draft}
      family={family}
      initialSubject={subject}
    />
  );
}
