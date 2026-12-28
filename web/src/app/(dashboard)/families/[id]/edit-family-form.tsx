"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import {
  updateFamily,
  archiveFamily,
  unarchiveFamily,
} from "@/lib/actions/families";

interface FamilyData {
  id: string;
  household_name: string;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state_region: string | null;
  postal_code: string | null;
  country: string | null;
  archived_at: string | null;
}

export function EditFamilyForm({
  family,
  canArchive,
}: {
  family: FamilyData;
  canArchive: boolean;
}) {
  const confirmDialog = useConfirm();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isArchived = family.archived_at !== null;

  async function handleArchiveToggle() {
    if (
      !isArchived &&
      !(await confirmDialog({
        title: "Archive this family?",
        body: "The household will be removed from the roster (recoverable via the Archived filter).",
        destructive: true,
        confirmLabel: "Archive",
      }))
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = isArchived
        ? await unarchiveFamily(family.id)
        : await archiveFamily(family.id);
      if (result.error) {
        setError(result.error);
      } else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateFamily(family.id, formData);
      if (result.error) {
        setError(result.error);
      } else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <Button icon="edit" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Edit Family
      </Button>

      <Modal
        open={open}
        onClose={() => !isPending && setOpen(false)}
        title="Edit Family"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}

          <Input
            id="edit-family-household_name"
            name="household_name"
            label="Household Name"
            required
            defaultValue={family.household_name}
          />

          <Input
            id="edit-family-address_line1"
            name="address_line1"
            label="Address"
            placeholder="Street address"
            defaultValue={family.address_line1 ?? ""}
          />

          <Input
            id="edit-family-address_line2"
            name="address_line2"
            label="Address Line 2"
            placeholder="Apt, suite, etc."
            defaultValue={family.address_line2 ?? ""}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              id="edit-family-city"
              name="city"
              label="City"
              defaultValue={family.city ?? ""}
            />
            <Input
              id="edit-family-state_region"
              name="state_region"
              label="State"
              defaultValue={family.state_region ?? ""}
            />
            <Input
              id="edit-family-postal_code"
              name="postal_code"
              label="ZIP Code"
              defaultValue={family.postal_code ?? ""}
            />
          </div>

          <Input
            id="edit-family-country"
            name="country"
            label="Country"
            defaultValue={family.country ?? ""}
          />

          {canArchive && (
            <div className="border-t border-gray-200 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="subsection-title">
                    {isArchived ? "Restore family" : "Archive family"}
                  </h3>
                  <p className="meta">
                    {isArchived
                      ? "Return this household to the active roster."
                      : "Remove from the roster; find it later under the Archived filter."}
                  </p>
                </div>
                <Button icon={isArchived ? "undo" : "archive"}
                  type="button"
                  variant={isArchived ? "outline" : "danger"}
                  size="sm"
                  disabled={isPending}
                  onClick={handleArchiveToggle}
                >
                  {isArchived ? "Restore" : "Archive"}
                </Button>
              </div>
            </div>
          )}

          <div className="form-actions">
            <Button type="submit" loading={isPending}>
              Save Changes
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
