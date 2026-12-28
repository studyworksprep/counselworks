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
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { createWorkflowTemplate } from "@/lib/actions/workflows";
import { WORKFLOW_TYPE_OPTIONS } from "@/lib/constants/workflows";

export function NewTemplateForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await createWorkflowTemplate(formData);

    if (result.error) {
      setError(result.error);
      setLoading(false);
    } else if ("id" in result) {
      router.push(`/workflows/${result.id}`);
    }
  }

  return (
    <PageShell
      title="New Workflow Template"
      description="Define a reusable plan you can apply to a student"
    >
      <ArrowLink back href="/workflows" className="mb-5">All workflows</ArrowLink>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <SectionCard title="Template details" icon="workflows" headingId="template-details">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <Alert>{error}</Alert>
            )}

            <Input
              id="name"
              name="name"
              label="Name"
              required
              placeholder='e.g. "Senior Year Application Cycle"'
            />

            <Textarea
              id="description"
              name="description"
              label="Description"
              rows={3}
              placeholder="What does this workflow guide students through?"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                id="workflow_type"
                name="workflow_type"
                label="Type"
                required
                placeholder="Select a type"
                options={[...WORKFLOW_TYPE_OPTIONS]}
              />
              <Input
                id="category"
                name="category"
                label="Category"
                placeholder="e.g. Junior, Senior"
              />
            </div>

            <div className="form-actions">
              <Button icon="add" type="submit" loading={loading}>
                Create Template
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
              >
                Cancel
              </Button>
            </div>
          </form>
        </SectionCard>
        <NextStepsCard
          steps={[
            "Add the steps, with who does each one and when it is due.",
            "Apply the template to a student. You can adjust every step in the preview.",
          ]}
        />
      </div>
    </PageShell>
  );
}
