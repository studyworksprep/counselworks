"use client";

import { useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { polishMeetingSummary } from "@/lib/actions/meeting-summary";
import { MEETING_SUMMARY_POLISH_LIMIT, MEETING_SUMMARY_TONES, type MeetingSummaryTone } from "@/lib/constants/meetings";

export function MeetingSummaryEditor({ meetingId, initialSummary, canPolish }: {
  meetingId: string;
  initialSummary: string;
  canPolish: boolean;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const revision = useRef(0);
  const [notes, setNotes] = useState(initialSummary);
  const [tone, setTone] = useState<MeetingSummaryTone>("Direct");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const tooLong = notes.trim().length > MEETING_SUMMARY_POLISH_LIMIT;

  function clearSuggestion() {
    revision.current++;
    setPreview("");
    setError("");
  }

  async function polish() {
    clearSuggestion();
    const requestedRevision = revision.current;
    setPending(true);
    try {
      const result = await polishMeetingSummary({ meetingId, tone, notes });
      if (revision.current !== requestedRevision) return;
      if ("error" in result) setError(result.error);
      else setPreview(result.summary);
    } catch {
      if (revision.current === requestedRevision) setError("Couldn’t reach Polish. Try again or save your notes as written.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">Meeting Summary</label>
      <textarea
        ref={field}
        id={id}
        name="summary"
        rows={4}
        value={notes}
        onChange={e => { setNotes(e.target.value); clearSuggestion(); }}
        placeholder="What did you discuss and agree to do next?"
        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
      />
      {canPolish && <>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-gray-700" htmlFor={id + "-tone"}>Tone</label>
          <Select id={id + "-tone"} value={tone} className="w-auto py-1.5"
            options={MEETING_SUMMARY_TONES.map(value => ({ value, label: value }))}
            onChange={e => { setTone(e.target.value as MeetingSummaryTone); clearSuggestion(); }}
          />
          <Button type="button" icon="ai" size="sm" variant="outline" loading={pending}
            disabled={!notes.trim() || tooLong} onClick={polish}>
            {pending ? "Polishing…" : "Polish"}
          </Button>
        </div>
        {tooLong && <p className="text-sm text-gray-600">Polish supports up to {MEETING_SUMMARY_POLISH_LIMIT.toLocaleString("en-US")} characters. You can still save the full summary.</p>}
        {error && <Alert>{error}</Alert>}
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {pending ? "Polishing meeting notes." : preview ? "Polished draft ready for review." : ""}
        </div>
        {preview && (
          <section aria-label="Polished draft" className="space-y-3 rounded-lg border border-primary-100 bg-primary-50 p-3">
            <h3 className="text-sm font-semibold text-gray-900">Polished draft</h3>
            <p className="whitespace-pre-wrap break-words text-sm text-gray-800">{preview}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => {
                setNotes(preview);
                clearSuggestion();
                field.current?.focus();
              }}>Use draft</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => {
                clearSuggestion();
                field.current?.focus();
              }}>Keep my notes</Button>
            </div>
          </section>
        )}
      </>}
    </div>
  );
}
