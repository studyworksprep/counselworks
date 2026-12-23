import { PortalMessages } from "@/components/portal/portal-messages";
import { getFirmTimezone, getParentConversations, getTaskHelpDraft } from "@/lib/db/queries";

export default async function FamilyMessagesPage({ searchParams }: { searchParams: Promise<{ task?: string }> }) {
  const { task } = await searchParams;
  const [draft, conversations, timezone] = await Promise.all([
    getTaskHelpDraft(task),
    getParentConversations(),
    getFirmTimezone(),
  ]);

  return (
    <PortalMessages
      conversations={conversations}
      timezone={timezone ?? "America/New_York"}
      initialMessage={draft}
    />
  );
}
