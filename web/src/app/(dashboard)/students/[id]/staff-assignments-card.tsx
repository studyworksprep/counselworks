"use client";

import { useState, useTransition } from "react";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import {
  assignStaffToStudent,
  removeStaffAssignment,
} from "@/lib/actions/assignments";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { humanizeToken } from "@/lib/utils";

interface AssignmentRow {
  id: string;
  assignment_type: string;
  is_primary: boolean;
  users: { first_name: string; last_name: string } | null;
}

interface StaffOption {
  id: string;
  name: string;
}

interface Props {
  studentId: string;
  assignments: AssignmentRow[];
  staff: StaffOption[];
  canManage: boolean;
}

const ASSIGNMENT_TYPE_OPTIONS = [
  { value: "counselor", label: "Counselor" },
  { value: "essay_coach", label: "Essay coach" },
  { value: "tutor", label: "Tutor" },
  { value: "read_only_staff", label: "Read-only staff" },
];

function formatType(t: string): string {
  return ASSIGNMENT_TYPE_OPTIONS.find((o) => o.value === t)?.label ??
    humanizeToken(t);
}

export function StaffAssignmentsCard({
  studentId,
  assignments,
  staff,
  canManage,
}: Props) {
  const [showAdd, setShowAdd] = useState(false);

  return (
    <SectionCard
      title="Staff Assignments"
      icon="assign"
      action={
        canManage && (
          <Button icon="assign" size="sm" variant="outline" onClick={() => setShowAdd(true)}>
            Assign
          </Button>
        )
      }
    >
      {assignments.length === 0 ? (
        <SectionEmpty>Nobody is assigned yet.</SectionEmpty>
      ) : (
        <ul className="row-list">
          {assignments.map((a) => (
            <AssignmentRowItem key={a.id} assignment={a} canManage={canManage} />
          ))}
        </ul>
      )}

      <AddAssignmentModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        studentId={studentId}
        staff={staff}
      />
    </SectionCard>
  );
}

function AssignmentRowItem({
  assignment,
  canManage,
}: {
  assignment: AssignmentRow;
  canManage: boolean;
}) {
  const confirmDialog = useConfirm();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();
  const user = assignment.users;

  async function handleRemove() {
    if (!(await confirmDialog({ title: `Remove ${user ? `${user.first_name} ${user.last_name}` : "this person"} from this student?`, destructive: true, confirmLabel: "Remove" }))) return;
    setError(null);
    startTransition(async () => {
      const result = await removeStaffAssignment(assignment.id);
      if (result.error) setError(result.error);
      else commitWrite();
    });
  }

  return (
    <li className="list-row justify-start">
      <Avatar
        firstName={user?.first_name ?? ""}
        lastName={user?.last_name ?? ""}
        size="sm"
      />
      <div className="min-w-0 flex-1 basis-24">
        <p className="break-words text-sm font-semibold text-gray-900">
          {user ? `${user.first_name} ${user.last_name}` : "Unknown"}
        </p>
        <p className="meta">
          {formatType(assignment.assignment_type)}
          {assignment.is_primary && " · Primary"}
        </p>
        {error && <p role="alert" className="text-xs text-danger-700">{error}</p>}
      </div>
      {canManage && (
        <Button
          size="sm"
          variant="ghost"
          icon="delete"
          onClick={handleRemove}
          disabled={isPending}
          aria-label={`Remove assignment for ${user ? `${user.first_name} ${user.last_name}` : "unknown staff"}`}
        />
      )}
    </li>
  );
}

function AddAssignmentModal({
  open,
  onClose,
  studentId,
  staff,
}: {
  open: boolean;
  onClose: () => void;
  studentId: string;
  staff: StaffOption[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    formData.set("student_id", studentId);
    startTransition(async () => {
      const result = await assignStaffToStudent(formData);
      // The modal closes only on success — the golden-path E2E relies on
      // that as its deterministic success signal.
      if (result.error) setError(result.error);
      else commitWrite(onClose);
    });
  }

  return (
    <Modal open={open} onClose={onClose} title="Assign staff">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}
        <Select
          id="assignment-user_id"
          name="user_id"
          label="Staff member"
          required
          placeholder="Select someone"
          options={staff.map((s) => ({ value: s.id, label: s.name }))}
        />
        <Select
          id="assignment-assignment_type"
          name="assignment_type"
          label="Role"
          required
          defaultValue="counselor"
          options={ASSIGNMENT_TYPE_OPTIONS}
        />
        <label className="check-row">
          <input
            type="checkbox"
            name="is_primary"
            value="true"
          />
          Primary for this role
        </label>
        <div className="form-actions">
          <Button icon="assign" type="submit" disabled={isPending || staff.length === 0}>
            {isPending ? "Assigning..." : "Assign"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
