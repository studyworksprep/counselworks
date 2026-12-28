"use client";

import { useState, useTransition } from "react";
import { SectionCard } from "@/components/cards/section-card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { Alert } from "@/components/ui/alert";
import { StatusChip } from "@/components/ui/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/modals/modal";
import { formatDate } from "@/lib/utils";
import {
  sendStudentInvite,
  resendStudentInvite,
  revokeStudentInvite,
} from "@/lib/actions/invitations";

interface InvitationSummary {
  id: string;
  email: string;
  status: "pending" | "accepted";
  sent_at: string;
  accepted_at: string | null;
}

interface Props {
  studentId: string;
  studentEmail: string | null;
  portalAccountLinked: boolean | null;
  invitation: InvitationSummary | null;
  canInvite: boolean;
}

export function PortalInviteCard({
  studentId,
  studentEmail,
  portalAccountLinked,
  invitation,
  canInvite,
}: Props) {
  const confirmDialog = useConfirm();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<"new" | "resend">("new");
  const [email, setEmail] = useState(studentEmail ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function openSend() {
    setMode("new");
    setEmail(studentEmail ?? "");
    setNote("");
    setError(null);
    setModalOpen(true);
  }

  function openResend() {
    setMode("resend");
    setNote("");
    setError(null);
    setModalOpen(true);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result =
        mode === "new"
          ? await sendStudentInvite({ studentId, email, note })
          : invitation
            ? await resendStudentInvite({
                invitationId: invitation.id,
                note,
              })
            : { error: "No invitation to resend" };
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setModalOpen(false);
    });
  }

  async function revoke() {
    if (!invitation) return;
    if (
      !(await confirmDialog({
        title: "Revoke this invitation?",
        body: "The student won't be able to use the existing link.",
        destructive: true,
        confirmLabel: "Revoke",
      }))
    ) {
      return;
    }
    startTransition(async () => {
      const result = await revokeStudentInvite({ invitationId: invitation.id });
      if ("error" in result) {
        toast(result.error, "error");
      }
    });
  }

  return (
    <section aria-label="Student portal account">
    <SectionCard title="Portal account" icon="profile">
        {portalAccountLinked === null ? (
          <p role="status" className="text-sm text-gray-600">
            Portal account status is unavailable. Refresh the page before inviting this student.
          </p>
        ) : portalAccountLinked ? (
          <div className="space-y-1 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone="done">{invitation?.status === "accepted" ? "Joined" : "Account linked"}</StatusChip>
              <span className="text-gray-600">
                {invitation?.accepted_at
                  ? formatDate(invitation.accepted_at)
                  : ""}
              </span>
            </div>
            <p className="meta [overflow-wrap:anywhere]">{studentEmail ?? invitation?.email}</p>
            <p className="meta">A sign-in account is already linked to this student. No new invitation is needed.</p>
          </div>
        ) : invitation?.status === "pending" ? (
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone="attention" icon="clock">Pending</StatusChip>
              <span className="text-gray-600">
                sent {formatDate(invitation.sent_at)}
              </span>
            </div>
            <p className="meta [overflow-wrap:anywhere]">{invitation.email}</p>
            {canInvite && (
              <div className="flex flex-wrap gap-2 pt-1">
                <Button icon="send"
                  size="sm"
                  variant="outline"
                  onClick={openResend}
                  disabled={isPending}
                >
                  Resend
                </Button>
                <Button icon="reject"
                  size="sm"
                  variant="ghost"
                  onClick={revoke}
                  disabled={isPending}
                >
                  Revoke
                </Button>
              </div>
            )}
          </div>
        ) : invitation?.status === "accepted" ? (
          <div className="space-y-2 text-sm">
            <StatusChip tone="attention">Invitation accepted</StatusChip>
            <p className="meta [overflow-wrap:anywhere]">{invitation.email}</p>
            <p className="text-gray-600">The sign-in account link is incomplete. Ask a firm administrator to review it.</p>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="text-gray-600">
              This student doesn&apos;t have a portal account yet.
            </p>
            {canInvite && (
              <Button icon="email" size="sm" onClick={openSend} disabled={isPending}>
                Invite to portal
              </Button>
            )}
          </div>
        )}

      <Modal
        open={modalOpen}
        onClose={() => !isPending && setModalOpen(false)}
        title={mode === "new" ? "Invite student to portal" : "Resend invitation"}
        description={
          mode === "new"
            ? "We'll send a sign-up link to the email below."
            : "This revokes the current link and sends a fresh one."
        }
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setModalOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button icon="send" onClick={submit} loading={isPending}>
              {mode === "new" ? "Send invite" : "Resend"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {mode === "new" && (
            <Input
              id="invite-email"
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
              required
            />
          )}
          <Textarea
            id="invite-note"
            label="Personal note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Looking forward to working with you this year!"
          />
          {error && <Alert>{error}</Alert>}
        </div>
      </Modal>
    </SectionCard>
    </section>
  );
}
