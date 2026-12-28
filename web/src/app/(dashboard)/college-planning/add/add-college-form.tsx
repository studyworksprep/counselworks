"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { ArrowLink } from "@/components/ui/arrow-link";
import { addStudentCollege } from "@/lib/actions/colleges";
import { APPLICATION_ROUNDS } from "@/lib/constants/applications";
import { COLLEGE_LIST_CATEGORIES } from "@/lib/constants/colleges";

interface Props {
  students: { id: string; name: string }[];
  colleges: { id: string; name: string }[];
}

export function AddCollegeForm({ students, colleges }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await addStudentCollege(formData);

    if (result.error) {
      setError(result.error);
      setLoading(false);
    } else {
      router.push("/college-planning");
    }
  }

  return (
    <PageShell
      title="Add to College List"
      description="Add a college to a student's research list"
    >
      <ArrowLink back href="/college-planning" className="mb-5">All college lists</ArrowLink>
      <Card className="max-w-2xl">
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <p className="text-sm text-gray-600">Verified required supplements for the student’s entry year will appear in Essays automatically. <a href="/essays/library" target="_blank" rel="noreferrer" className="link">Check library coverage</a>.</p>
            {error && (
              <Alert>{error}</Alert>
            )}

            <Select
              id="add-student_id"
              name="student_id"
              label="Student"
              required
              placeholder="Select a student"
              options={students.map((s) => ({
                value: s.id,
                label: s.name,
              }))}
            />

            <Select
              id="add-college_id"
              name="college_id"
              label="College"
              required
              placeholder="Select a college"
              options={colleges.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
            />

            <Select
              id="add-category"
              name="category"
              label="Category"
              required
              placeholder="Select category"
              options={[...COLLEGE_LIST_CATEGORIES]}
            />

            <Select
              id="add-round_type"
              name="round_type"
              label="Application Round"
              placeholder="Select round (optional)"
              options={[...APPLICATION_ROUNDS]}
            />

            <Input id="add-major" name="intended_major" label="Intended Major" placeholder="e.g. Computer Science" />

            <div className="form-actions">
              <Button icon="add" type="submit" loading={loading}>
                Add to List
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
        </CardContent>
      </Card>
    </PageShell>
  );
}
