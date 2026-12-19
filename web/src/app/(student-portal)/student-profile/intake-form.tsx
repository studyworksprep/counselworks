"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { submitStudentIntake } from "@/lib/actions/profile";
import {
  TestingAndPreferenceFields,
  TestingRowsEditor,
  ActivitiesRowsEditor,
  AwardsRowsEditor,
  type ProfileValues,
} from "@/components/profile/profile-fields";

/**
 * Student intake: scores, preferences, activities, and awards — the
 * onboarding questionnaire the counselor reviews on the student page. The
 * button sits on the Profile page's completeness strip.
 */
export function StudentIntakeForm({
  profile,
  intakeSubmittedAt,
}: {
  profile: ProfileValues;
  intakeSubmittedAt: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await submitStudentIntake(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button icon="edit" onClick={() => setOpen(true)}>
        {intakeSubmittedAt ? "Update my info" : "Complete my profile"}
      </Button>

      <Modal
        open={open}
        onClose={() => !isPending && setOpen(false)}
        title="My profile"
        description="Share your scores, activities, and college preferences."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}
          <TestingAndPreferenceFields values={profile} />
          <TestingRowsEditor initial={profile.testing_summary_json} />
          <ActivitiesRowsEditor initial={profile.activities_json} />
          <AwardsRowsEditor initial={profile.awards_json} />
          <div className="form-actions">
            <Button type="submit" loading={isPending}>
              Save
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
