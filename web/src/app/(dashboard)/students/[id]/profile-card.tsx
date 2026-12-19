"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { updateStudentProfile } from "@/lib/actions/profile";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import {
  TestingAndPreferenceFields,
  FinancialFields,
  TestingRowsEditor,
  ActivitiesRowsEditor,
  AwardsRowsEditor,
  type ProfileValues,
} from "@/components/profile/profile-fields";

/**
 * Counselor-facing profile editor: the write path for every field the
 * recommendation scorer and fit analysis read. The button sits on the
 * Profile tab's completeness strip; the page shows the saved values.
 */
export function ProfileEditButton({
  studentId,
  profile,
}: {
  studentId: string;
  profile: ProfileValues;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateStudentProfile(studentId, formData);
      // The modal closes only on success — the golden-path E2E relies on
      // that as its deterministic success signal.
      if ("error" in result && result.error) setError(result.error);
      else commitWrite(() => setOpen(false));
    });
  }

  return (
    <>
      {/* The golden-path E2E opens the editor by this exact name. */}
      <Button icon="edit" onClick={() => setOpen(true)}>
        Edit
      </Button>

      <Modal
        open={open}
        onClose={() => !isPending && setOpen(false)}
        title="Edit profile & preferences"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}
          <TestingAndPreferenceFields values={profile} />
          <FinancialFields values={profile} />
          <TestingRowsEditor initial={profile.testing_summary_json} />
          <ActivitiesRowsEditor initial={profile.activities_json} />
          <AwardsRowsEditor initial={profile.awards_json} />
          <div className="form-actions">
            <Button type="submit" loading={isPending}>
              Save Profile
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
