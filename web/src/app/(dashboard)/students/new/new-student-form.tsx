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
import { Select } from "@/components/ui/select";
import { createStudent } from "@/lib/actions/students";

export function NewStudentForm({
  families,
  initialFamilyId,
}: {
  families: { id: string; household_name: string }[];
  initialFamilyId?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 6 }, (_, i) => ({
    value: String(currentYear + i),
    label: `Class of ${currentYear + i}`,
  }));

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await createStudent(formData);

    if (result.error) {
      setError(result.error);
      setLoading(false);
    } else if ("id" in result) {
      router.push(`/students/${result.id}`);
    }
  }

  return (
    <PageShell title="Add Student" description="Create a new student record">
      <ArrowLink back href="/students" className="mb-5">All students</ArrowLink>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <SectionCard title="Student details" icon="students" headingId="student-details">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && <Alert>{error}</Alert>}
            {families.length === 0 && (
              <p className="callout callout-warning">
                A student belongs to a family, and there are none yet.{" "}
                <ArrowLink href="/families/new" icon="families">Add a family first</ArrowLink>
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input id="first_name" name="first_name" label="First name" required />
              <Input id="last_name" name="last_name" label="Last name" required />
              <Select
                id="graduation_year"
                name="graduation_year"
                label="Graduation year"
                required
                options={yearOptions}
                placeholder="Select year"
              />
              <Select
                id="family_id"
                name="family_id"
                label="Family"
                required
                defaultValue={initialFamilyId ?? ""}
                options={families.map((f) => ({ value: f.id, label: f.household_name }))}
                placeholder="Select family"
              />
            </div>
            <Input id="school_name" name="school_name" label="School name" />
            <div className="form-actions">
              <Button icon="add" type="submit" loading={loading}>
                Create Student
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </form>
        </SectionCard>
        <NextStepsCard
          steps={[
            "Assign a counselor on the student's page. Counselors see only the students assigned to them.",
            "Invite the student to their portal from the same page.",
          ]}
          manyHint="Adding several students?"
        />
      </div>
    </PageShell>
  );
}
