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
import { cn } from "@/lib/utils";
import {
  WHOLE_FAMILY,
  messageRecipients,
  parseSubjects,
  type FamilyMessageOptions,
} from "@/lib/messages/family-subjects";
import { joinNames, type ConversationRow } from "@/lib/messages/threads";

const START_LABEL = "Message your counselor";

/**
 * For a parent of several children: any number of them, or the whole family.
 * Names the counselors the message will reach, since siblings may have
 * different ones.
 */
function SubjectPicker({
  family,
  chosen,
  onChange,
}: {
  family: FamilyMessageOptions;
  chosen: string[];
  onChange: (chosen: string[]) => void;
}) {
  const subjects = parseSubjects(chosen, family.children);
  const recipients =
    "studentIds" in subjects ? messageRecipients(family, subjects.studentIds).map((c) => c.name) : [];

  function toggle(value: string, checked: boolean) {
    if (!checked) onChange(chosen.filter((c) => c !== value));
    else if (value === WHOLE_FAMILY) onChange([WHOLE_FAMILY]);
    else onChange([...chosen.filter((c) => c !== WHOLE_FAMILY), value]);
  }

  return (
    <fieldset>
      <legend className="field-label">Who is this about?</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {[...family.children, { id: WHOLE_FAMILY, name: "General or whole family" }].map(({ id, name }) => (
          <label key={id} className={cn("option-card", id === WHOLE_FAMILY && "sm:col-span-2")}>
            <input
              type="checkbox"
              checked={chosen.includes(id)}
              onChange={(e) => toggle(id, e.target.checked)}
            />
            {name}
          </label>
        ))}
      </div>
      <p className="field-hint" aria-live="polite">
        {recipients.length > 0 ? `Goes to ${joinNames(recipients)}.` : "Choose one child, several, or the whole family."}
      </p>
    </fieldset>
  );
}

/**
 * Messages for a student or a parent: only the conversations they are in,
 * and a way to start one with their counselor.
 */
export function PortalMessages({
  conversations,
  timezone,
  initialMessage = "",
  family,
  initialSubject = null,
}: {
  conversations: ConversationRow[];
  timezone: string;
  /** Prefilled from "Ask about this task". */
  initialMessage?: string;
  /** Parents only. */
  family?: FamilyMessageOptions;
  /** The child a referenced task belongs to. */
  initialSubject?: string | null;
}) {
  const asksSubject = !!family && family.children.length > 1;
  const conversation = useConversation();
  const [showNew, setShowNew] = useState(!!initialMessage);
  const [message, setMessage] = useState(initialMessage);
  const [about, setAbout] = useState<string[]>(
    family?.children.some((c) => c.id === initialSubject) ? [initialSubject!] : []
  );
  const [error, setError] = useState<string | null>(null);
  const [isCreating, startCreating] = useTransition();

  function handleCreate() {
    setError(null);
    startCreating(async () => {
      const formData = new FormData();
      formData.set("message", message);
      for (const value of about) formData.append("about", value);
      const result = await createPortalConversation(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setShowNew(false);
      setMessage("");
      setAbout([]);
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
        trapFocus
        description={
          asksSubject
            ? "Start a new conversation. Everyone it goes to is notified by email."
            : "Start a new conversation. Your counselor is notified by email."
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowNew(false)} disabled={isCreating}>
              Cancel
            </Button>
            <Button icon="send" onClick={handleCreate} loading={isCreating} disabled={!message.trim() || (asksSubject && about.length === 0)}>
              Send
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {error && <Alert>{error}</Alert>}
          {asksSubject && <SubjectPicker family={family} chosen={about} onChange={setAbout} />}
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
