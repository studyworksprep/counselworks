"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveCollegePlan } from "@/lib/actions/saved-colleges";
import { cn } from "@/lib/utils";

const ratings = [
  { value: "", label: "Unrated" },
  { value: "1", label: "1 – Low" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
  { value: "5", label: "5 – High" },
];

type Plan = { collegeId: string; name: string; interest: number | null; questions: string; revision?: string };

/**
 * The student's private interest rating and open questions for one college.
 * Shared by the Planning view on Applications and the college cards on My
 * College List, so both edit the same private record the same way.
 */
export function PrivatePlanForm({ row, className, stacked }: {
  row: Plan;
  className?: string;
  /** One column, for a narrow card or side panel. */
  stacked?: boolean;
}) {
  const id = useId();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const original = { interest: row.interest?.toString() ?? "", questions: row.questions, revision: row.revision };
  // Keep the original revision with unsaved edits through sorts and refreshes.
  const [draft, setDraft] = useState<typeof original | null>(null);
  const fields = draft ?? original;
  function edit(change: Partial<Pick<typeof fields, "interest" | "questions">>) {
    setSaved(false);
    setDraft({ ...fields, ...change });
  }
  function submit() {
    if (!draft) return;
    const form = new FormData();
    form.set("college_id", row.collegeId);
    if (draft.revision) form.set("updated_at", draft.revision);
    form.set("private_interest", draft.interest);
    form.set("open_questions", draft.questions.trim());
    setError("");
    start(async () => {
      const result = await saveCollegePlan(form);
      if ("error" in result) setError(result.error);
      else {
        setDraft(null);
        setSaved(true);
      }
    });
  }
  return (
    <form className={cn("inset grid gap-3", !stacked && "sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]", className)}
      onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <Select id={id} label={`My interest in ${row.name}`} options={ratings} disabled={pending}
        value={fields.interest} onChange={(event) => edit({ interest: event.target.value })} />
      <Textarea id={`${id}-questions`} label={`Open questions about ${row.name}`} rows={2} maxLength={2000}
        placeholder="What do you still want to find out?" disabled={pending} value={fields.questions}
        onChange={(event) => edit({ questions: event.target.value })} />
      <div className={cn("flex flex-wrap items-center gap-2", !stacked && "sm:col-span-2")}>
        <Button type="submit" size="sm" loading={pending}
          disabled={fields.interest === original.interest && fields.questions.trim() === original.questions}>Save plan</Button>
        {draft && <Button type="button" variant="ghost" size="sm" disabled={pending}
          onClick={() => { setDraft(null); setError(""); }}>Cancel</Button>}
        {saved && <span role="status">Saved privately</span>}
        {error && <span role="alert" className="text-danger-700">{error}</span>}
      </div>
    </form>
  );
}
