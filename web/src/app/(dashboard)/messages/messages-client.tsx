"use client";

import { useEffect, useState, useTransition } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { MessageCenter } from "@/components/messages/message-center";
import { TaskReference } from "@/components/messages/task-reference";
import { useConversation } from "@/components/messages/use-conversation";
import { Modal } from "@/components/modals/modal";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { createConversation, listClientParticipants } from "@/lib/actions/messages";
import type { ConversationRow } from "@/lib/messages/threads";

interface ClientParticipant {
  id: string;
  name: string;
  role: "student" | "parent";
}

const CLIENT_ROLE_LABELS: Record<ClientParticipant["role"], string> = {
  student: "Student",
  parent: "Parent",
};

function NewConversationModal({
  onClose,
  students,
  staff,
  onCreated,
  initialMessage = "",
}: {
  onClose: () => void;
  students: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  onCreated: (id: string) => void;
  initialMessage?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [clients, setClients] = useState<ClientParticipant[]>([]);
  const [checkedClients, setCheckedClients] = useState<Set<string>>(new Set());
  const [loadingClients, startLoadingClients] = useTransition();

  function handleStudentChange(studentId: string) {
    setClients([]);
    setCheckedClients(new Set());
    setError(null);
    if (!studentId) return;
    startLoadingClients(async () => {
      const result = await listClientParticipants(studentId);
      if ("error" in result) setError(result.error ?? "Portal accounts didn't load");
      else setClients(result.clients);
    });
  }

  function toggleClient(id: string) {
    setCheckedClients((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const audience = clients.some(
    (c) => checkedClients.has(c.id) && c.role === "parent"
  )
    ? "Visible in the family portal"
    : clients.some((c) => checkedClients.has(c.id))
      ? "Visible in the student portal"
      : "Staff only";

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await createConversation(formData);
      if (result.error) {
        setError(result.error);
      } else if (result.id) {
        onCreated(result.id);
        onClose();
      }
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New Conversation"
      description="Start a conversation with staff or about a student"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}

        <Select
          id="new-conversation-student"
          name="student_id"
          label="Related Student"
          placeholder="None"
          options={students.map((s) => ({ value: s.id, label: s.name }))}
          onChange={(e) => handleStudentChange(e.target.value)}
        />

        <Select
          id="new-conversation-staff"
          name="participant_ids"
          label="Add Staff Participant"
          placeholder="Select staff member"
          options={staff.map((s) => ({ value: s.id, label: s.name }))}
        />

        <fieldset>
          <legend className="field-label">Client Participants</legend>
          {loadingClients ? (
            <p className="text-xs text-gray-600">Loading portal accounts…</p>
          ) : clients.length === 0 ? (
            <p className="inset text-xs text-gray-600">
              Select a student to message them or their parents. Only
              household members with an <span className="font-medium">active
              portal account</span> can join a conversation — invite the rest
              from the student or family page first.
            </p>
          ) : (
            <div className="space-y-1.5">
              {clients.map((c) => (
                <label
                  key={c.id} className="check-row"
                >
                  <input
                    type="checkbox"
                    name="participant_ids"
                    value={c.id}
                    checked={checkedClients.has(c.id)}
                    onChange={() => toggleClient(c.id)}
                  />
                  {c.name}
                  <Badge variant="default">{CLIENT_ROLE_LABELS[c.role]}</Badge>
                </label>
              ))}
            </div>
          )}
          <p className="callout callout-info mt-3">{audience}</p>
        </fieldset>

        <div>
          <label htmlFor="new-conversation-message" className="field-label">
            Message *
          </label>
          <TaskReference body={initialMessage} />
          <textarea
            id="new-conversation-message"
            name="message"
            defaultValue={initialMessage}
            required
            rows={3}
            placeholder="Write a message..."
            className="field"
          />
        </div>

        <div className="form-actions">
          <Button icon="messages" type="submit" loading={isPending}>
            Start Conversation
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function MessagesClient({
  conversations,
  timezone,
  students,
  staff,
  capped = false,
  initialConversationId = null,
  initialMessage = "",
}: {
  conversations: ConversationRow[];
  timezone: string;
  students: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  /** True when the recent-activity window was hit (fix plan 11.1). */
  capped?: boolean;
  /** Deep-link target from quick-find (fix plan 11.3): /messages?c=<id>. */
  initialConversationId?: string | null;
  initialMessage?: string;
}) {
  const conversation = useConversation();
  const { open } = conversation;
  const [showNew, setShowNew] = useState(!!initialMessage);

  // Deferred so opening never sets state synchronously in the effect.
  useEffect(() => {
    if (!initialConversationId) return;
    const t = setTimeout(() => void open(initialConversationId), 0);
    return () => clearTimeout(t);
  }, [initialConversationId, open]);

  return (
    <PageShell
      title="Messages"
      description="Conversations with students, parents and your team."
      actions={
        <Button icon="add" onClick={() => setShowNew(true)}>
          New Conversation
        </Button>
      }
    >
      <MessageCenter
        rows={conversations}
        conversation={conversation}
        timezone={timezone}
        staff
        footnote={
          capped
            ? `Showing the ${conversations.length} most recent conversations. Use quick find to reach an older one.`
            : undefined
        }
        empty={{
          title: "No conversations",
          description: "Start a conversation with a student, a parent or someone on your team.",
          actionLabel: "New Conversation",
          onAction: () => setShowNew(true),
        }}
      />

      {/* Mounted per use, so a reopened form never keeps the last one's people. */}
      {showNew && (
        <NewConversationModal
          initialMessage={initialMessage}
          onClose={() => setShowNew(false)}
          students={students}
          staff={staff}
          onCreated={(id) => void open(id)}
        />
      )}
    </PageShell>
  );
}
