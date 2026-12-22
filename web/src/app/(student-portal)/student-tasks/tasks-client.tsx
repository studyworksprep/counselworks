"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { createStudentPortalTask } from "@/lib/actions/tasks";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";

export function AddPersonalTaskForm() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const commitWrite = useWriteRefresh();
  const formRef = useRef<HTMLFormElement>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await createStudentPortalTask(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      commitWrite(() => formRef.current?.reset());
    });
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-2"
    >
      <label className="min-w-48 flex-1">
        <span className="field-label">Add a personal task</span>
        <input
          name="title"
          required
          placeholder="e.g. Draft UChicago supplement outline"
          className="field"
        />
      </label>
      <label>
        <span className="field-label">Due date (optional)</span>
        <input name="due_at" type="date" className="field" />
      </label>
      <Button icon="add" type="submit" loading={isPending}>
        Add
      </Button>
      {error && <p role="alert" className="w-full text-xs text-danger-700">{error}</p>}
    </form>
  );
}
