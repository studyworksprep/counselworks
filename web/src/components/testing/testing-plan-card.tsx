"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { saveTestSitting, deleteTestSitting } from "@/lib/actions/testing";
import {
  TEST_TYPES,
  TEST_TYPE_LABELS,
  SITTING_STATUSES,
  SITTING_STATUS_LABELS,
  SITTING_STATUS_TONES,
  registrationNeedsAttention,
} from "@/lib/constants/testing";
import { formatDate } from "@/lib/utils";
import type { TestSittingRow } from "@/lib/db/queries";

/**
 * Testing plan (fix plan 10.6). Staff manage sittings; the student portal
 * mounts the same card read-only.
 */
export function TestingPlanCard({
  studentId,
  sittings,
  readOnly = false,
}: {
  studentId: string;
  sittings: TestSittingRow[];
  readOnly?: boolean;
}) {
  const [editing, setEditing] = useState<TestSittingRow | null | "new">(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const confirmDialog = useConfirm();

  const today = new Date().toISOString().slice(0, 10);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await saveTestSitting(studentId, formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setEditing(null);
      router.refresh();
    });
  }

  async function handleDelete(sitting: TestSittingRow) {
    const test = TEST_TYPE_LABELS[sitting.test_type] ?? "this test";
    if (
      !(await confirmDialog({
        title: `Delete the ${test} sitting?`,
        body: "Its dates and score are removed from the testing plan.",
        destructive: true,
        confirmLabel: "Delete",
      }))
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await deleteTestSitting(sitting.id);
      if ("error" in result && result.error) setError(result.error);
      else setEditing(null);
      router.refresh();
    });
  }

  const current = editing !== null && editing !== "new" ? editing : null;

  return (
    <SectionCard
      title="Testing plan"
      icon="readiness"
      headingId="testing-plan"
      count={sittings.length || undefined}
      action={
        !readOnly && (
          <Button
            icon={editing === "new" ? undefined : "add"}
            size="sm"
            variant="outline"
            onClick={() => setEditing(editing === "new" ? null : "new")}
          >
            {editing === "new" ? "Close" : "Add sitting"}
          </Button>
        )
      }
    >
        {error && <Alert className="mb-3">{error}</Alert>}

        {editing !== null && !readOnly && (
          <form
            key={current?.id ?? "new"}
            onSubmit={handleSubmit}
            className="inset mb-4 space-y-4"
          >
            {current && (
              <input type="hidden" name="sitting_id" value={current.id} />
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                id="sitting-test_type"
                name="test_type"
                label="Test"
                required
                defaultValue={current?.test_type ?? ""}
                placeholder="Select test"
                options={TEST_TYPES.map((t) => ({
                  value: t.value,
                  label: t.label,
                }))}
              />
              <Select
                id="sitting-status"
                name="status"
                label="Status"
                defaultValue={current?.status ?? "planned"}
                options={SITTING_STATUSES.map((s) => ({
                  value: s.value,
                  label: s.label,
                }))}
              />
              <Input
                id="sitting-test_date"
                name="test_date"
                label="Test date"
                type="date"
                defaultValue={current?.test_date ?? ""}
              />
              <Input
                id="sitting-registration_deadline"
                name="registration_deadline"
                label="Registration deadline"
                type="date"
                defaultValue={current?.registration_deadline ?? ""}
              />
              <Input
                id="sitting-score"
                name="score"
                label="Score"
                placeholder="After completion"
                defaultValue={current?.score ?? ""}
              />
              <Input
                id="sitting-notes"
                name="notes"
                label="Notes"
                defaultValue={current?.notes ?? ""}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={isPending}>
                Save
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {sittings.length === 0 ? (
          <SectionEmpty>
            No sittings planned yet.
            {readOnly && " Your counselor will build your testing plan."}
          </SectionEmpty>
        ) : (
          <ul className="row-list">
            {sittings.map((s) => {
              const urgent = registrationNeedsAttention(s, today);
              const test = TEST_TYPE_LABELS[s.test_type] ?? "Test";
              return (
                <li key={s.id} className="list-row">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-sm font-semibold text-gray-900">
                      {[test, s.test_date && formatDate(s.test_date), s.score].filter(Boolean).join(" · ")}
                    </p>
                    {s.registration_deadline && s.status === "planned" && (
                      <p className={urgent ? "text-xs font-semibold text-danger-700" : "meta"}>
                        Register by {formatDate(s.registration_deadline)}
                        {urgent && (s.registration_deadline < today ? " — deadline passed" : " — deadline approaching")}
                      </p>
                    )}
                    {s.notes && <p className="meta">{s.notes}</p>}
                  </div>
                  <StatusChip tone={SITTING_STATUS_TONES[s.status] ?? "neutral"}>
                    {SITTING_STATUS_LABELS[s.status] ?? "Unknown status"}
                  </StatusChip>
                  {!readOnly && (
                    <div className="flex items-center">
                      <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditing(s)} aria-label={`Edit ${test} sitting`} />
                      <Button size="sm" variant="ghost" icon="delete" onClick={() => handleDelete(s)} disabled={isPending} aria-label={`Delete ${test} sitting`} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </SectionCard>
  );
}
