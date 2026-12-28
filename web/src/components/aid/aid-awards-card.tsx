"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import {
  addAidAward,
  deleteAidAward,
  setApplicationCost,
} from "@/lib/actions/aid";
import {
  AID_KINDS,
  AID_KIND_LABELS,
  isGiftAid,
  computeNetCost,
  formatUsd,
} from "@/lib/constants/aid";

export interface AidAwardItem {
  id: string;
  kind: string;
  name: string;
  annual_amount: number;
  renewable: boolean;
  notes?: string | null;
}

/**
 * Financial aid on the application detail page (fix plan 10.6): the award
 * letter's cost of attendance, individual awards, and the resulting net cost.
 */
export function AidAwardsCard({
  applicationId,
  costOfAttendance,
  tuitionEstimate,
  awards,
}: {
  applicationId: string;
  costOfAttendance: number | null;
  tuitionEstimate: number | null;
  awards: AidAwardItem[];
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const confirm = useConfirm();

  const net = computeNetCost({ costOfAttendance, tuitionEstimate, awards });

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await addAidAward(applicationId, formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setShowAdd(false);
      router.refresh();
    });
  }

  async function handleDelete(award: AidAwardItem) {
    const ok = await confirm({
      title: "Remove this award?",
      body: `"${award.name}" will be deleted and the net cost recalculated.`,
      confirmLabel: "Remove award",
      destructive: true,
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteAidAward(award.id);
      if ("error" in result && result.error) setError(result.error);
      else router.refresh();
    });
  }

  function handleCostBlur(e: React.FocusEvent<HTMLInputElement>) {
    if (e.target.value === e.target.defaultValue) return;
    setError(null);
    const formData = new FormData();
    formData.set("cost_of_attendance", e.target.value);
    startTransition(async () => {
      const result = await setApplicationCost(applicationId, formData);
      if ("error" in result && result.error) setError(result.error);
      else router.refresh();
    });
  }

  const figures = [
    { label: "Gift aid", value: formatUsd(net.giftAid) },
    { label: "Loans and work-study", value: formatUsd(net.otherAid) },
    {
      label: "Net cost per year",
      value: `${formatUsd(net.netCost)}${net.costSource === "tuition_estimate" ? " (est.)" : ""}`,
    },
  ];

  return (
    <SectionCard
      title="Financial aid"
      icon="billing"
      headingId="financial-aid"
      action={
        <Button
          icon={showAdd ? "close" : "add"}
          size="sm"
          variant="outline"
          aria-expanded={showAdd}
          onClick={() => setShowAdd(!showAdd)}
        >
          {showAdd ? "Close" : "Add Award"}
        </Button>
      }
    >
      {error && <Alert className="mb-4">{error}</Alert>}

      <dl className="detail-grid grid-cols-2 sm:grid-cols-3">
        {figures.map((figure) => (
          <div key={figure.label}>
            <dt>{figure.label}</dt>
            <dd className="tabular-nums">{figure.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 sm:max-w-xs">
        <Input
          id="cost_of_attendance"
          name="cost_of_attendance"
          label="Cost of attendance per year"
          inputMode="decimal"
          defaultValue={costOfAttendance ?? ""}
          placeholder={tuitionEstimate ? `est. ${formatUsd(tuitionEstimate)}` : "$"}
          onBlur={handleCostBlur}
        />
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="inset mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              id="award_kind"
              name="kind"
              label="Type"
              required
              placeholder="Select type"
              options={AID_KINDS.map((k) => ({ value: k.value, label: k.label }))}
            />
            <Input id="award_amount" name="annual_amount" label="Annual amount" placeholder="$12,000" required />
          </div>
          <Input id="award_name" name="name" label="Name" placeholder="e.g. Presidential Scholarship" required />
          <label className="check-row">
            <input type="checkbox" name="renewable" defaultChecked />
            Renewable all four years
          </label>
          <Input id="award_notes" name="notes" label="Notes" placeholder="Conditions, GPA requirement…" />
          <Button type="submit" size="sm" loading={isPending}>
            Save Award
          </Button>
        </form>
      )}

      <div className="mt-5">
        {awards.length === 0 ? (
          <SectionEmpty>
            No awards recorded yet. Add them from the award letter once decisions arrive.
          </SectionEmpty>
        ) : (
          <ul className="row-list">
            {awards.map((award) => (
              <li key={award.id} className="list-row">
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{award.name}</p>
                  <p className="meta">
                    {AID_KIND_LABELS[award.kind] ?? award.kind}
                    {award.renewable ? " · renewable" : " · one year only"}
                  </p>
                  {award.notes && <p className="meta [overflow-wrap:anywhere]">{award.notes}</p>}
                </div>
                <StatusChip tone={isGiftAid(award.kind) ? "done" : "neutral"}>
                  {formatUsd(award.annual_amount)}/yr
                </StatusChip>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="delete"
                  aria-label={`Remove ${award.name}`}
                  onClick={() => void handleDelete(award)}
                  disabled={isPending}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}
