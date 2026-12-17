"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { suggestCollege, withdrawCollegeSuggestion } from "@/lib/actions/college-suggestions";

/** "Suggest to my counselor" with an optional note, inline on a college card. */
export function SuggestCollegeButton({ collegeId, collegeName }: { collegeId: string; collegeName: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  if (!open)
    return (
      <Button size="sm" variant="outline" icon="send" onClick={() => setOpen(true)}>
        Suggest to my counselor
      </Button>
    );
  return (
    <form
      className="w-full space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData();
        form.set("college_id", collegeId);
        form.set("note", note);
        startTransition(async () => {
          const result = await suggestCollege(form);
          if ("error" in result) {
            setError(result.error);
            return;
          }
          setNote("");
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <Textarea
        id={`suggest-note-${collegeId}`}
        label={`Why ${collegeName}? (optional)`}
        value={note}
        disabled={pending}
        maxLength={1000}
        rows={2}
        onChange={(e) => setNote(e.target.value)}
      />
      <p className="meta">Your counselor will see this message. Your private note stays with you.</p>
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" icon="send" loading={pending}>
          Send suggestion
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Withdraw a suggestion the counselor has not answered yet. */
export function WithdrawSuggestionButton({ id, submittedAt }: { id: string; submittedAt: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant="ghost"
        icon="undo"
        loading={pending}
        onClick={() => {
          const form = new FormData();
          form.set("id", id);
          form.set("submitted_at", submittedAt);
          startTransition(async () => {
            const result = await withdrawCollegeSuggestion(form);
            if ("error" in result) setError(result.error);
            else router.refresh();
          });
        }}
      >
        Withdraw
      </Button>
      {error && (
        <p role="alert" className="text-xs text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}
