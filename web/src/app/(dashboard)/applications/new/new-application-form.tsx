"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard } from "@/components/cards/section-card";
import { NextStepsCard } from "@/components/cards/next-steps-card";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { createApplication } from "@/lib/actions/applications";
import { APPLICATION_ROUNDS } from "@/lib/constants/applications";

interface Props {
  students: { id: string; name: string }[];
  colleges: { id: string; name: string }[];
  initialStudentId?: string | null;
  initialCollegeId?: string | null;
}

export function NewApplicationForm({
  students,
  colleges,
  initialStudentId,
  initialCollegeId,
}: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await createApplication(formData);

    if (result.error) {
      setError(result.error);
      setLoading(false);
    } else if ("id" in result) {
      router.push(`/applications/${result.id}`);
    }
  }

  return (
    <PageShell
      title="Add Application"
      description="Track a new college application for a student"
    >
      <ArrowLink back href="/applications" className="mb-5">All applications</ArrowLink>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <SectionCard title="Application details" icon="applications" headingId="application-details">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && <Alert>{error}</Alert>}
            {students.length === 0 && (
              <p className="callout callout-warning">
                An application belongs to a student, and you have none yet.{" "}
                <ArrowLink href="/students" icon="students">Open Students</ArrowLink>
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                id="student_id"
                name="student_id"
                label="Student"
                required
                placeholder="Select a student"
                defaultValue={initialStudentId ?? ""}
                options={students.map((s) => ({ value: s.id, label: s.name }))}
              />
              <Select
                id="college_id"
                name="college_id"
                label="College"
                required
                placeholder="Select a college"
                defaultValue={initialCollegeId ?? ""}
                options={colleges.map((c) => ({ value: c.id, label: c.name }))}
              />
              <Select
                id="application_type"
                name="application_type"
                label="Application round"
                required
                placeholder="Select a round"
                options={APPLICATION_ROUNDS.map((r) => ({ value: r.value, label: r.label }))}
              />
              <Input id="deadline_at" name="deadline_at" label="Deadline" type="date" aria-describedby="deadline-hint" />
            </div>
            <p id="deadline-hint" className="meta">
              Leave the deadline blank to use the round&apos;s default for the student&apos;s class
              year, set in Settings. You can change it later.
            </p>
            <div className="form-actions">
              <Button icon="add" type="submit" loading={loading}>
                Create Application
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </form>
        </SectionCard>
        <NextStepsCard
          steps={[
            "Confirm the deadline with the college.",
            "Work through the requirements checklist on the application's page.",
            "Link the student's essays to it.",
          ]}
        />
      </div>
    </PageShell>
  );
}
