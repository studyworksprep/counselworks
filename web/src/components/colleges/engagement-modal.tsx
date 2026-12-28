"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import {
  updateInterview,
  addEngagementEntry,
  removeEngagementEntry,
} from "@/lib/actions/engagement";
import {
  INTERVIEW_STATUSES,
  ENGAGEMENT_TYPES,
  ENGAGEMENT_TYPE_LABELS,
  parseEngagementLog,
  type EngagementEntry,
} from "@/lib/constants/engagement";
import { formatDate } from "@/lib/utils";

/**
 * Interviews & demonstrated interest per list row (fix plan 10.9).
 * Staff-managed; the student portal renders the same data read-only.
 */
export function EngagementModal({
  open,
  onClose,
  studentCollegeId,
  collegeName,
  interviewStatus,
  interviewAt,
  engagementLog,
}: {
  open: boolean;
  onClose: () => void;
  studentCollegeId: string;
  collegeName: string;
  interviewStatus: string | null;
  interviewAt: string | null;
  engagementLog: unknown;
}) {
  const [error, setError] = useState<string | null>(null);
  const [savedInterview, setSavedInterview] = useState(false);
  const [log, setLog] = useState<EngagementEntry[] | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const confirmDialog = useConfirm();

  const entries = log ?? parseEngagementLog(engagementLog);

  function handleInterview(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSavedInterview(false);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateInterview(studentCollegeId, formData);
      if ("error" in result && result.error) setError(result.error);
      else {
        setSavedInterview(true);
        router.refresh();
      }
    });
  }

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      const result = await addEngagementEntry(studentCollegeId, formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      if ("log" in result && result.log) setLog(result.log);
      form.reset();
      router.refresh();
    });
  }

  async function handleRemove(index: number) {
    if (!(await confirmDialog({ title: "Remove this activity?", destructive: true, confirmLabel: "Remove" }))) return;
    setError(null);
    startTransition(async () => {
      const result = await removeEngagementEntry(studentCollegeId, index);
      if ("error" in result && result.error) setError(result.error);
      if ("log" in result && result.log) setLog(result.log);
      router.refresh();
    });
  }

  return (
    <Modal
      open={open}
      onClose={() => !isPending && onClose()}
      title={`Interviews & visits — ${collegeName}`}
      description="Interview progress and the demonstrated-interest log for this college."
    >
      <div className="space-y-5">
        {error && <Alert>{error}</Alert>}

        <form onSubmit={handleInterview} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              id="engagement-interview_status"
              name="interview_status"
              label="Interview"
              defaultValue={interviewStatus ?? ""}
              placeholder="Not tracked"
              options={INTERVIEW_STATUSES.map((s) => ({
                value: s.value,
                label: s.label,
              }))}
            />
            <Input
              id="engagement-interview_at"
              name="interview_at"
              label="Interview date"
              type="date"
              defaultValue={interviewAt ?? ""}
            />
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" loading={isPending}>
              Save Interview
            </Button>
            {savedInterview && (
              <span role="status" className="text-sm font-medium text-success-700">Saved</span>
            )}
          </div>
        </form>

        <div className="border-t border-gray-100 pt-4">
          <h3 className="subsection-title mb-3">Demonstrated interest</h3>
          {entries.length === 0 ? (
            <p className="inset mb-3 text-sm text-gray-600">No activity logged yet.</p>
          ) : (
            <ul className="row-list mb-3">
              {entries.map((entry, i) => (
                <li key={`${entry.type}-${entry.date}-${i}`} className="list-row">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-sm font-semibold text-gray-900">
                      {ENGAGEMENT_TYPE_LABELS[entry.type] ?? "Activity"}
                    </p>
                    {(entry.date || entry.note) && (
                      <p className="meta">
                        {[entry.date && formatDate(entry.date), entry.note].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  <Button size="sm" variant="ghost" icon="delete" onClick={() => handleRemove(i)} disabled={isPending}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleAdd} className="inset space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                id="engagement-type"
                name="type"
                label="Activity"
                required
                placeholder="Select activity"
                options={ENGAGEMENT_TYPES.map((t) => ({
                  value: t.value,
                  label: t.label,
                }))}
              />
              <Input id="engagement-date" name="date" label="Date" type="date" />
            </div>
            <Input
              id="engagement-note"
              name="note"
              label="Note"
              placeholder="e.g. Toured campus, met admissions rep"
            />
            <Button icon="add" type="submit" size="sm" variant="outline" loading={isPending}>
              Log Activity
            </Button>
          </form>
        </div>
      </div>
    </Modal>
  );
}
