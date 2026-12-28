"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { FAMILY_RELATIONSHIP_OPTIONS } from "@/lib/constants/families";
import {
  updateFamilyMember,
  removeFamilyMember,
  deactivatePortalAccount,
} from "@/lib/actions/families";

const relationshipOptions = [...FAMILY_RELATIONSHIP_OPTIONS];

/**
 * Member lifecycle controls (fix plan 8.9): edit relationship (and name
 * while unclaimed), remove from the household, and deactivate an active
 * portal account (owner/admin).
 */
export function MemberRowActions({
  member,
  canDeactivate,
}: {
  member: {
    id: string;
    first_name: string;
    last_name: string;
    relationship_type: string;
    portal_status: "active" | "pending" | "none";
  };
  canDeactivate: boolean;
}) {
  const confirmDialog = useConfirm();
  const toast = useToast();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isClaimed = member.portal_status === "active";

  function handleEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateFamilyMember(member.id, formData);
      if (result.error) setError(result.error);
      else {
        setEditOpen(false);
        router.refresh();
      }
    });
  }

  async function handleRemove() {
    if (
      !(await confirmDialog({
        title: `Remove ${member.first_name} from this household?`,
        body: "Their account (if any) is kept — only the family link is removed.",
        destructive: true,
        confirmLabel: "Remove",
      }))
    ) {
      return;
    }
    startTransition(async () => {
      const result = await removeFamilyMember(member.id);
      if (result.error) toast(result.error, "error");
      else router.refresh();
    });
  }

  async function handleDeactivate() {
    if (
      !(await confirmDialog({
        title: `Deactivate ${member.first_name}'s portal access?`,
        body: "They will no longer be able to sign in to the family portal.",
        destructive: true,
        confirmLabel: "Deactivate",
      }))
    ) {
      return;
    }
    startTransition(async () => {
      const result = await deactivatePortalAccount(member.id);
      if (result.error) toast(result.error, "error");
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditOpen(true)} aria-label={`Edit ${member.first_name}`}>
        Edit
      </Button>
      {isClaimed && canDeactivate && (
        <Button
          size="sm"
          variant="ghost"
          icon="close"
          onClick={handleDeactivate}
          disabled={isPending}
          aria-label={`Deactivate portal for ${member.first_name}`}
        >
          Deactivate portal
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        icon="delete"
        onClick={handleRemove}
        disabled={isPending}
        aria-label={`Remove ${member.first_name} from household`}
      >
        Remove
      </Button>

      <Modal
        open={editOpen}
        onClose={() => !isPending && setEditOpen(false)}
        title={`Edit ${member.first_name} ${member.last_name}`}
      >
        <form onSubmit={handleEdit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}
          {isClaimed ? (
            <p className="meta">
              This member has an active portal account and manages their own
              name and email.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                id={`member-${member.id}-first_name`}
                name="first_name"
                label="First Name"
                defaultValue={member.first_name}
              />
              <Input
                id={`member-${member.id}-last_name`}
                name="last_name"
                label="Last Name"
                defaultValue={member.last_name}
              />
            </div>
          )}
          <Select
            id={`member-${member.id}-relationship_type`}
                name="relationship_type"
            label="Relationship"
            defaultValue={member.relationship_type}
            options={relationshipOptions}
          />
          <div className="form-actions">
            <Button type="submit" loading={isPending}>
              Save
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
