"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { addStudentCollege } from "@/lib/actions/colleges";
import { StatusChip } from "@/components/ui/status-chip";
import { APPLICATION_ROUNDS } from "@/lib/constants/applications";
import { COLLEGE_LIST_CATEGORIES } from "@/lib/constants/colleges";

const ROUND_OPTIONS = [{ value: "", label: "Undecided" }, ...APPLICATION_ROUNDS];

/**
 * Add a college to a student's list from Discover/Recommend results —
 * closes the "research tools dead-end back at the detail page" gap.
 * When studentId is provided (Recommend) the student is fixed; otherwise
 * (Discover) the modal offers a student select.
 */
export function AddToListButton({
  collegeId,
  collegeName,
  studentId,
  students,
}: {
  collegeId: string;
  collegeName: string;
  studentId?: string;
  students?: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    formData.set("college_id", collegeId);
    if (studentId) formData.set("student_id", studentId);
    startTransition(async () => {
      const result = await addStudentCollege(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setAdded(true);
      router.refresh();
    });
  }

  if (added) {
    return (
      <StatusChip tone="done">Added</StatusChip>
    );
  }

  return (
    <>
      <Button icon="add"
        size="sm"
        variant="outline"
        className="whitespace-nowrap"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        Add to list
      </Button>
      <Modal
        open={open}
        onClose={() => !isPending && setOpen(false)}
        title={`Add ${collegeName} to a college list`}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}
          {!studentId && students && (
            <Select
              id={`add-student-${collegeId}`}
              name="student_id"
              label="Student"
              required
              placeholder="Select student"
              options={students.map((s) => ({ value: s.id, label: s.name }))}
            />
          )}
          {/* Required with a placeholder — a silent "Safety" default filed
              recommended reaches as safeties (fix plan 7.9). */}
          <Select
            id={`add-category-${collegeId}`}
            name="category"
            label="Category"
            required
            placeholder="Select category"
            options={[...COLLEGE_LIST_CATEGORIES]}
          />
          <Select id={`add-round-${collegeId}`} name="round_type" label="Application round" options={ROUND_OPTIONS} />
          <div className="form-actions">
            <Button icon="add" type="submit" loading={isPending}>
              Add to list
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
