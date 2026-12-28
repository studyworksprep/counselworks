"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { addFamilyMember } from "@/lib/actions/families";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { FAMILY_RELATIONSHIP_OPTIONS } from "@/lib/constants/families";

const relationshipOptions = [...FAMILY_RELATIONSHIP_OPTIONS];

export function AddMemberForm({ familyId }: { familyId: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  if (!open) {
    return (
      <Button icon="add" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Add Member
      </Button>
    );
  }

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await addFamilyMember(familyId, formData);
      if (result.error) {
        setError(result.error);
      } else {
        // Repaint via useWriteRefresh: the action's own revalidation payload
        // is intermittently discarded client-side (PR #17).
        commitWrite(() => setOpen(false));
      }
    });
  }

  return (
    <form action={handleSubmit} className="inset basis-full space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          id="new-member-first-name"
          name="first_name"
          label="First Name"
          required
          placeholder="Jane"
        />
        <Input
          id="new-member-last-name"
          name="last_name"
          label="Last Name"
          required
          placeholder="Smith"
        />
      </div>
      <Input
        id="new-member-email"
        name="email"
        type="email"
        label="Email"
        required
        placeholder="jane@example.com"
      />
      <Select
        id="new-member-relationship-type"
        name="relationship_type"
        label="Relationship"
        options={relationshipOptions}
        placeholder="Select relationship"
        required
      />
      <label className="check-row">
        <input type="checkbox" name="is_primary_contact" />
        Primary contact
      </label>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <Button icon="add" type="submit" size="sm" loading={isPending}>
          Add Member
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
