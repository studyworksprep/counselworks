"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { Textarea } from "@/components/ui/textarea";
import { saveCollege, removeSavedCollege, updateSavedCollegeNote } from "@/lib/actions/saved-colleges";
import type { PrivateCollegeNote } from "@/lib/db/queries";

export function SaveCollegeButton({ collegeId, saved, variant }: {
  collegeId: string;
  saved: boolean;
  /** Quieter beside another primary action. */
  variant?: "outline";
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  if (saved) {
    return (
      <LinkButton variant="secondary" size="sm" icon="check" href={`/student-colleges?tab=saved#saved-${collegeId}`}>
        Saved
      </LinkButton>
    );
  }
  return (
    <div>
      <Button size="sm" variant={variant} loading={pending} onClick={() => {
        const form = new FormData();
        form.set("college_id", collegeId);
        setError("");
        start(async () => {
          const result = await saveCollege(form);
          if ("error" in result) setError(result.error);
        });
      }}>Save privately</Button>
      {error && <p role="alert" className="mt-1 text-sm text-danger-700">{error}</p>}
    </div>
  );
}

type Props = {
  collegeId: string;
  collegeName: string;
  saved?: PrivateCollegeNote | null;
  removable?: boolean;
};

/** Private text has its own form. It never becomes the message to the counselor. */
export function PrivateCollegeNoteEditor({ collegeId, collegeName, saved, removable }: Props) {
  const id = useId();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  // Keep the original revision beside the draft. A concurrent refresh should
  // neither discard the student's typing nor silently accept a newer version.
  const [draft, setDraft] = useState<{ text: string; revision?: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const reset = () => { setDraft(null); setRemoving(null); setError(""); };

  function submit() {
    if (!draft && !removing) return;
    const form = new FormData();
    form.set("college_id", collegeId);
    const revision = draft?.revision ?? removing;
    if (revision) form.set("updated_at", revision);
    if (draft) form.set("note", draft.text.trim());
    const action = removing ? removeSavedCollege : revision ? updateSavedCollegeNote : saveCollege;
    setError("");
    start(async () => {
      const result = await action(form);
      if ("error" in result) setError(result.error);
      else reset();
    });
  }

  return (
    <div className="min-w-0 space-y-2 text-sm [overflow-wrap:anywhere]">
      {draft ? (
        <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <Textarea
            id={id} label={`Private note for ${collegeName}`} maxLength={2000} rows={4}
            placeholder="What draws you here? What do you still want to find out?"
            aria-describedby={`${id}-privacy`} value={draft.text} disabled={pending}
            onChange={(event) => setDraft({ ...draft, text: event.target.value })}
          />
          <p id={`${id}-privacy`} className="meta">Only you can see this note, even if you suggest the college.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" type="submit" loading={pending}
              disabled={draft.text.trim() === (saved?.note ?? "")}>Save note</Button>
            <Button size="sm" type="button" variant="ghost" disabled={pending} onClick={reset}>Cancel</Button>
          </div>
        </form>
      ) : removing ? (
        <div className="space-y-2">
          <p>Remove {collegeName} from Saved? This deletes any private note, interest rating and open questions for this college. Any suggestion you sent will stay with your counselor.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="danger" loading={pending} onClick={submit}>Remove</Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={reset}>Cancel</Button>
          </div>
        </div>
      ) : (
        <>
          {saved?.note && (
            <div className="inset">
              <p className="eyebrow mb-1">Private note</p>
              <p className="whitespace-pre-wrap text-ink-800">{saved.note}</p>
            </div>
          )}
          <div className="-mx-2 flex flex-wrap items-center justify-between gap-1">
            <Button variant="ghost" icon="edit" size="sm"
              onClick={() => setDraft({ text: saved?.note ?? "", revision: saved?.updated_at })}>
              {saved?.note ? "Edit private note" : "Add private note"}
            </Button>
            {removable && saved && (
              <Button size="sm" variant="ghost" onClick={() => setRemoving(saved.updated_at)}>Unsave</Button>
            )}
          </div>
        </>
      )}
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    </div>
  );
}
