"use client";

import { useState, useTransition } from "react";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { StatusChip } from "@/components/ui/status-chip";
import { useToast } from "@/components/ui/toast";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { formatDate } from "@/lib/utils";
import { createNote, archiveNote } from "@/lib/actions/notes";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";

export interface NoteItem {
  id: string;
  title: string | null;
  body: string;
  note_type: string;
  visibility_scope: string;
  created_at: string;
}

/**
 * Staff-side notes list with creation and archive. Used on the student and
 * family detail pages; exactly one of studentId/familyId is set.
 */
export function NotesCard({
  notes,
  studentId,
  familyId,
}: {
  notes: NoteItem[];
  studentId?: string;
  familyId?: string;
}) {
  const confirmDialog = useConfirm();
  const toast = useToast();
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    if (studentId) formData.set("student_id", studentId);
    if (familyId) formData.set("family_id", familyId);
    startTransition(async () => {
      const result = await createNote(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      // Repaint via useWriteRefresh: the action's own revalidation payload
      // is intermittently discarded client-side (PR #17).
      commitWrite(() => setShowModal(false));
    });
  }

  async function handleArchive(noteId: string) {
    if (!(await confirmDialog({ title: "Archive this note?", body: "It will no longer show here or in the portal.", destructive: true, confirmLabel: "Archive" }))) return;
    startTransition(async () => {
      const result = await archiveNote(noteId);
      if ("error" in result && result.error) toast(result.error, "error");
      else commitWrite();
    });
  }

  return (
    <SectionCard
      title="Notes"
      icon="edit"
      headingId="notes"
      count={notes.length || undefined}
      action={
        <Button icon="add" size="sm" variant="outline" onClick={() => setShowModal(true)}>
          Add Note
        </Button>
      }
    >
      {notes.length === 0 ? (
        <SectionEmpty>No notes yet.</SectionEmpty>
      ) : (
        <ul className="row-list">
          {notes.map((note) => (
            <li key={note.id} className="list-row block space-y-2 py-3">
              {note.title && <p className="text-sm font-semibold text-gray-900">{note.title}</p>}
              <p className="whitespace-pre-wrap text-sm text-gray-700 [overflow-wrap:anywhere]">{note.body}</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="meta">{formatDate(note.created_at)}</span>
                <StatusChip
                  tone={note.visibility_scope === "family" ? "active" : "muted"}
                  icon={note.visibility_scope === "family" ? "person" : "lock"}
                >
                  {note.visibility_scope === "family" ? "Shared with family" : "Staff only"}
                </StatusChip>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="archive"
                  className="ml-auto"
                  onClick={() => handleArchive(note.id)}
                  disabled={isPending}
                >
                  Archive
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={showModal}
        onClose={() => !isPending && setShowModal(false)}
        title="Add Note"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}
          <Input id="note-title" name="title" label="Title" placeholder="Optional" />
          <Textarea id="note-body" name="body" label="Note" required rows={4} />
          <Select
            id="note-visibility_scope"
            name="visibility_scope"
            label="Visible to"
            options={[
              { value: "staff", label: "Staff only" },
              { value: "family", label: "Shared with student & family" },
            ]}
          />
          <div className="form-actions">
            <Button type="submit" loading={isPending}>
              Save Note
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowModal(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </SectionCard>
  );
}
