"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SectionCard } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { decideCollegeSuggestion } from "@/lib/actions/college-suggestions";
import {
  COLLEGE_LIST_CATEGORIES,
  COLLEGE_SUGGESTION_STAFF_LABELS,
  COLLEGE_SUGGESTION_STATUS_TONES,
} from "@/lib/constants/colleges";
import { EarlierSuggestions } from "./suggestion-history";
import { formatDate } from "@/lib/utils";
import type { StaffCollegeSuggestion } from "@/lib/db/queries";

function Decide({ studentId, suggestion }: { studentId: string; suggestion: StaffCollegeSuggestion }) {
  const router = useRouter();
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function decide(decision: "add" | "decline") {
    const form = new FormData();
    form.set("id", suggestion.id);
    form.set("submitted_at", suggestion.submitted_at);
    form.set("student_id", studentId);
    form.set("decision", decision);
    form.set("category", category);
    form.set("note", note);
    startTransition(async () => {
      const result = await decideCollegeSuggestion(form);
      if ("error" in result) setError(result.error);
      else router.refresh();
    });
  }
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
      <Select
        id={`suggestion-category-${suggestion.id}`}
        label="List category"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        placeholder="Choose to add"
        options={COLLEGE_LIST_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
      />
      <Textarea
        id={`suggestion-note-${suggestion.id}`}
        label="Note to the student (optional)"
        rows={2}
        maxLength={1000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-sm text-danger-700 sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button size="sm" icon="add" loading={pending} disabled={!category} onClick={() => decide("add")}>
          Add to list
        </Button>
        <Button size="sm" variant="outline" icon="reject" disabled={pending} onClick={() => decide("decline")}>
          Decline
        </Button>
      </div>
    </div>
  );
}

/**
 * Colleges the student suggested from Explore colleges (unlocked by finishing
 * interview stage 1). An owner, admin or assigned counselor adds or declines;
 * other staff see the list read-only. Parents never see this card's data.
 */
export function StudentSuggestionsCard({
  studentId,
  suggestions,
  canDecide,
}: {
  studentId: string;
  suggestions: StaffCollegeSuggestion[];
  canDecide: boolean;
}) {
  const pendingCount = suggestions.filter((s) => s.status === "pending").length;
  return (
    <div id="student-suggestions" className="scroll-mt-20">
      <SectionCard
        title="Suggested by the student"
        icon="search"
        count={pendingCount ? `${pendingCount} waiting` : undefined}
        headingId="student-suggestions-title"
      >
        <ul className="row-list">
          {suggestions.map((s) => (
            <li key={s.id} className="list-row block" data-done={s.status !== "pending" ? "true" : undefined}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink-900">{s.college?.name ?? "A college"}</p>
                  <p className="meta">
                    {[s.college?.city, s.college?.state_region].filter(Boolean).join(", ")}
                    {s.college?.city || s.college?.state_region ? " · " : ""}Suggested {formatDate(s.submitted_at)}
                    {s.decided_at ? ` · Answered ${formatDate(s.decided_at)}` : ""}
                  </p>
                  {s.note && <p className="mt-1 text-sm text-gray-700">Student’s note: {s.note}</p>}
                  {s.decision_note && <p className="mt-1 text-sm text-gray-700">Your note: {s.decision_note}</p>}
                </div>
                <StatusChip tone={COLLEGE_SUGGESTION_STATUS_TONES[s.status]}>{COLLEGE_SUGGESTION_STAFF_LABELS[s.status]}</StatusChip>
              </div>
              <EarlierSuggestions history={s.history} staff />
              {s.status === "pending" && canDecide && <Decide key={s.submitted_at} studentId={studentId} suggestion={s} />}
            </li>
          ))}
        </ul>
      </SectionCard>
    </div>
  );
}
