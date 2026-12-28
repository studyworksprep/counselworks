"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { useToast } from "@/components/ui/toast";
import {
  createRecommender,
  updateRecommenderStatus,
  deleteRecommender,
} from "@/lib/actions/recommenders";

export interface RecommenderRow {
  id: string;
  name: string;
  role_title: string | null;
  email: string | null;
  status: string;
  notes: string | null;
}

const STATUS_OPTIONS = [
  { value: "identified", label: "Identified" },
  { value: "asked", label: "Asked" },
  { value: "accepted", label: "Agreed to write" },
  { value: "submitted", label: "Submitted" },
  { value: "declined", label: "Declined" },
];

/**
 * Recommendation-letter tracking: who is writing, and where each letter
 * stands. One status per recommender (Common App model — letters are shared
 * across colleges). Complements the Recommendation Letters workflow template.
 */
export function RecommendersCard({
  studentId,
  recommenders,
}: {
  studentId: string;
  recommenders: RecommenderRow[];
}) {
  const confirmDialog = useConfirm();
  const toast = useToast();
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    formData.set("student_id", studentId);
    startTransition(async () => {
      const result = await createRecommender(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setShowModal(false);
      router.refresh();
    });
  }

  function handleStatusChange(id: string, status: string) {
    startTransition(async () => {
      const result = await updateRecommenderStatus(id, status);
      if ("error" in result && result.error) toast(result.error, "error");
      router.refresh();
    });
  }

  async function handleDelete(rec: RecommenderRow) {
    if (
      !(await confirmDialog({
        title: `Remove ${rec.name}?`,
        body: "Their letter status and notes are removed with them.",
        destructive: true,
        confirmLabel: "Remove",
      }))
    ) {
      return;
    }
    startTransition(async () => {
      const result = await deleteRecommender(rec.id);
      if ("error" in result && result.error) toast(result.error, "error");
      router.refresh();
    });
  }

  return (
    <SectionCard
      title="Recommenders"
      icon="email"
      headingId="recommenders"
      count={recommenders.length || undefined}
      action={
        <Button icon="add" size="sm" variant="outline" onClick={() => setShowModal(true)}>
          Add
        </Button>
      }
    >
      {recommenders.length === 0 ? (
        <SectionEmpty>
          Nobody added yet. Track who is writing each letter and where it stands.
        </SectionEmpty>
      ) : (
        <ul className="row-list">
          {recommenders.map((rec) => (
            <li key={rec.id} className="list-row">
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-sm font-semibold text-gray-900">{rec.name}</p>
                {(rec.role_title || rec.email) && (
                  <p className="meta [overflow-wrap:anywhere]">
                    {[rec.role_title, rec.email].filter(Boolean).join(" · ")}
                  </p>
                )}
                {rec.notes && <p className="mt-1 text-sm text-gray-700">{rec.notes}</p>}
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label={`Status for ${rec.name}`}
                  value={rec.status}
                  disabled={isPending}
                  onChange={(e) => handleStatusChange(rec.id, e.target.value)}
                  className="control"
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="delete"
                  onClick={() => handleDelete(rec)}
                  disabled={isPending}
                  aria-label={`Remove ${rec.name}`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={showModal}
        onClose={() => !isPending && setShowModal(false)}
        title="Add recommender"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}
          <Input id="recommender-name" name="name" label="Name" required placeholder="e.g. Ms. Rivera" />
          <Input
            id="recommender-role_title"
            name="role_title"
            label="Role"
            placeholder="e.g. AP Chemistry teacher (11th)"
          />
          <Input id="recommender-email" name="email" label="Email" type="email" placeholder="Optional" />
          <Input id="recommender-notes" name="notes" label="Notes" placeholder="Optional" />
          <div className="form-actions">
            <Button icon="add" type="submit" loading={isPending}>
              Add recommender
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
