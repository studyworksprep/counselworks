"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import {
  requestDocument,
  cancelDocumentRequest,
} from "@/lib/actions/documents";
import { formatCalendarDate, formatDate } from "@/lib/utils";
import type { DocumentRequestRow } from "@/lib/db/queries";
import { DOCUMENT_CATEGORIES } from "@/lib/constants/documents";
import type { StatusTone } from "@/lib/constants/tones";

const REQUEST_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  requested: { label: "Awaiting upload", tone: "attention" },
  fulfilled: { label: "Fulfilled", tone: "done" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

/**
 * Staff document-requests surface (fix plan 10.5): create a request, watch
 * its status, cancel it. Portal uploads flip requests to fulfilled.
 */
export function DocumentRequestsPanel({
  requests,
  students,
}: {
  requests: DocumentRequestRow[];
  students: { id: string; name: string }[];
}) {
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const confirm = useConfirm();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await requestDocument(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setShowModal(false);
      router.refresh();
    });
  }

  async function handleCancel(request: DocumentRequestRow) {
    const ok = await confirm({
      title: "Cancel this request?",
      body: `The family will no longer be asked for "${request.title}".`,
      confirmLabel: "Cancel request",
      cancelLabel: "Keep it",
      destructive: true,
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const result = await cancelDocumentRequest(request.id);
      if ("error" in result && result.error) setError(result.error);
      else router.refresh();
    });
  }

  const open = requests.filter((r) => r.status === "requested");
  const settled = requests.filter((r) => r.status !== "requested").slice(0, 5);

  return (
    <>
      <SectionCard
        title="Document requests"
        icon="documents"
        headingId="document-requests"
        count={open.length ? `${open.length} open` : undefined}
        action={
          <Button
            icon="documents"
            size="sm"
            variant="outline"
            onClick={() => {
              setError(null);
              setShowModal(true);
            }}
          >
            Request Document
          </Button>
        }
      >
        <p className="-mt-2 mb-4 text-sm text-gray-600">
          Clients see open requests on their portal and can upload directly
          against them.
        </p>
        {error && !showModal && <Alert className="mb-4">{error}</Alert>}
        {open.length === 0 && settled.length === 0 ? (
          <SectionEmpty>No requests yet.</SectionEmpty>
        ) : (
          <ul className="row-list">
            {[...open, ...settled].map((r) => {
              const status = REQUEST_STATUS[r.status] ?? REQUEST_STATUS.requested;
              return (
                <li
                  id={`request-${r.id}`}
                  key={r.id}
                  data-done={r.status !== "requested"}
                  className="list-row"
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{r.title}</p>
                    <p className="meta">
                      {[
                        r.student_name,
                        `Requested ${formatDate(r.created_at)}`,
                        r.due_at && `due ${formatCalendarDate(r.due_at)}`,
                        r.fulfilled_at && `uploaded ${formatDate(r.fulfilled_at)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {r.note && <p className="meta [overflow-wrap:anywhere]">Note: {r.note}</p>}
                  </div>
                  <StatusChip tone={status.tone}>{status.label}</StatusChip>
                  {r.status === "requested" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="close"
                      aria-label={`Cancel request for ${r.title}`}
                      disabled={isPending}
                      onClick={() => void handleCancel(r)}
                    >
                      Cancel
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <Modal
        open={showModal}
        onClose={() => !isPending && setShowModal(false)}
        title="Request a document"
        description="The family is notified and prompted to upload on their portal."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Input
            name="title"
            label="What do you need?"
            placeholder="e.g. Junior year transcript"
            required
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              name="category"
              label="Category"
              options={[...DOCUMENT_CATEGORIES]}
            />
            <Input name="due_at" label="Due date" type="date" />
          </div>
          <Select
            name="student_id"
            label="Student"
            required
            placeholder="Select student"
            options={students.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Textarea
            name="note"
            label="Note to family"
            placeholder="Optional context, e.g. which school year or format"
            rows={2}
          />
          <div className="form-actions">
            <Button icon="send" type="submit" loading={isPending}>
              Send Request
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowModal(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
