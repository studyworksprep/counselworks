"use client";

import { useState, useTransition } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { MessageCenter } from "@/components/messages/message-center";
import { TaskReference } from "@/components/messages/task-reference";
import { useConversation } from "@/components/messages/use-conversation";
import { Modal } from "@/components/modals/modal";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { createPortalConversation } from "@/lib/actions/messages";
import type { ConversationRow } from "@/lib/messages/threads";

const START_LABEL = "Message your counselor";

/**
 * Messages for a student or a parent: only the conversations they are in,
 * and a way to start one with their counselor.
 */
export function PortalMessages({
  conversations,
  timezone,
  initialMessage = "",
}: {
  conversations: ConversationRow[];
  timezone: string;
  /** Prefilled from "Ask about this task". */
  initialMessage?: string;
}) {
  const conversation = useConversation();
  const [showNew, setShowNew] = useState(!!initialMessage);
  const [message, setMessage] = useState(initialMessage);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, startCreating] = useTransition();

  function handleCreate() {
    setError(null);
    startCreating(async () => {
      const formData = new FormData();
      formData.set("message", message);
      const result = await createPortalConversation(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setShowNew(false);
      setMessage("");
      if ("id" in result && result.id) void conversation.open(result.id);
    });
  }

  return (
    <PageShell
      title="Messages"
      description="Conversations with your counseling team."
      actions={
        <Button icon="messages" onClick={() => setShowNew(true)}>
          {START_LABEL}
        </Button>
      }
    >
      <MessageCenter
        rows={conversations}
        conversation={conversation}
        timezone={timezone}
        empty={{
          title: "No conversations yet",
          description: "Ask a question or share an update. Your counselor's replies will show up here.",
          actionLabel: START_LABEL,
          onAction: () => setShowNew(true),
        }}
      />

      <Modal
        open={showNew}
        onClose={() => !isCreating && setShowNew(false)}
        title={START_LABEL}
        description="Start a new conversation. Your counselor is notified by email."
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowNew(false)} disabled={isCreating}>
              Cancel
            </Button>
            <Button icon="send" onClick={handleCreate} loading={isCreating} disabled={!message.trim()}>
              Send
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {error && <Alert>{error}</Alert>}
          <TaskReference body={message} />
          <textarea
            aria-label="Message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            placeholder="Write a message..."
            className="field"
          />
        </div>
      </Modal>
    </PageShell>
  );
}
