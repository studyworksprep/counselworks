"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard } from "@/components/cards/section-card";
import { NextStepsCard } from "@/components/cards/next-steps-card";
import { Alert } from "@/components/ui/alert";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createFamily } from "@/lib/actions/families";

export function NewFamilyForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await createFamily(formData);

    if (result.error) {
      setError(result.error);
      setLoading(false);
    } else if ("id" in result) {
      router.push(`/families/${result.id}`);
    }
  }

  return (
    <PageShell title="Add Family" description="Create a new family household">
      <ArrowLink back href="/families" className="mb-5">All families</ArrowLink>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <SectionCard title="Household details" icon="families" headingId="household-details">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && <Alert>{error}</Alert>}
            <Input
              id="household_name"
              name="household_name"
              label="Household name"
              required
              placeholder='e.g. "The Smith Family"'
            />
            <Input id="address_line1" name="address_line1" label="Address" placeholder="Street address" />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-[2fr_1fr_1fr]">
              <div className="col-span-2 sm:col-span-1">
                <Input id="city" name="city" label="City" />
              </div>
              <Input id="state_region" name="state_region" label="State" />
              <Input id="postal_code" name="postal_code" label="ZIP code" />
            </div>
            <div className="form-actions">
              <Button icon="add" type="submit" loading={loading}>
                Create Family
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </form>
        </SectionCard>
        <NextStepsCard
          steps={[
            "Add the parents and guardians on the family's page.",
            "Add their students, then invite everyone to their portals.",
          ]}
          manyHint="Adding several families?"
        />
      </div>
    </PageShell>
  );
}
