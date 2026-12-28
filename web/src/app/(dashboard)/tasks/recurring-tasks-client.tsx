"use client";

import { TaskOwnerFields } from "@/components/tasks/owner-fields";
import { useState, useTransition } from "react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import {
  archiveRecurringTask,
  createRecurringTask,
  setRecurringTaskActive,
  updateRecurringTask,
} from "@/lib/actions/recurring-tasks";
import type { RecurringTaskTemplateRow } from "@/lib/db/queries";
import {
  TASK_CADENCE_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  TASK_TYPE_OPTIONS,
  TASK_VISIBILITY_OPTIONS,
  VISIBILITY_SHORT_LABELS,
} from "@/lib/constants/tasks";
import { WEEKDAY_LABELS } from "@/lib/constants/meetings";

/**
 * Recurring task templates (fix plan 13.3) — the staff-side card on the
 * Tasks page and inside the student / family workspaces. Every generated
 * occurrence is an ordinary task in the table above; the template only
 * decides what, for whom, how often, and who sees it.
 */

const WEEKDAY_OPTIONS = WEEKDAY_LABELS.map((label, i) => ({
  value: String(i),
  label,
}));

const DAY_OF_MONTH_OPTIONS = Array.from({ length: 28 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));

function formatDay(iso: string | null) {
  if (!iso) return "—";
  return format(parseISO(iso), "MMM d, yyyy");
}

export function RecurringTaskModal({
  open,
  onClose,
  template,
  students,
  defaultStudentId,
  todayIso,
}: {
  open: boolean;
  onClose: () => void;
  /** Editing an existing template: every field initialises from the row. */
  template?: RecurringTaskTemplateRow;
  students: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  defaultStudentId?: string;
  /** Today's date from the server (no Date in render). */
  todayIso: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [cadence, setCadence] = useState<string>(template?.cadence ?? "weekly");
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = template
        ? await updateRecurringTask(template.id, formData)
        : await createRecurringTask(formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      commitWrite(onClose);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={template ? "Edit Recurring Task" : "New Recurring Task"}
      description="A task is created automatically on each occurrence"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}

        <Input
          name="title"
          label="Title"
          required
          defaultValue={template?.title ?? ""}
          placeholder="e.g. Weekly check-in"
        />

        <Input
          name="description"
          label="Description"
          defaultValue={template?.description ?? ""}
          placeholder="Optional details..."
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            name="cadence"
            label="Repeats"
            required
            value={cadence}
            onChange={(e) => setCadence(e.target.value)}
            options={[...TASK_CADENCE_OPTIONS]}
          />
          {cadence === "monthly" ? (
            <Select
              name="day_of_month"
              label="Day of month"
              required
              defaultValue={String(template?.day_of_month ?? 1)}
              options={DAY_OF_MONTH_OPTIONS}
            />
          ) : (
            <Select
              name="weekday"
              label="Weekday"
              required
              defaultValue={String(template?.weekday ?? 1)}
              options={WEEKDAY_OPTIONS}
            />
          )}
        </div>

        <Input
          name="starts_on"
          label="Starts on"
          type="date"
          required
          defaultValue={template?.starts_on ?? todayIso}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            name="priority"
            label="Priority"
            defaultValue={template?.priority ?? "medium"}
            options={[...TASK_PRIORITY_OPTIONS]}
          />
          <Select
            name="task_type"
            label="Type"
            defaultValue={template?.task_type ?? "general"}
            options={[...TASK_TYPE_OPTIONS]}
          />
        </div>

        <TaskOwnerFields students={students} defaultStudentId={template?.student_id ?? defaultStudentId}
          defaultUserId={template?.assigned_user_id ?? ""} defaultRole={template?.owner_role ?? "student"} />

        <Select
          name="visibility_scope"
          label="Visible to"
          defaultValue={template?.visibility_scope ?? "staff"}
          options={[...TASK_VISIBILITY_OPTIONS]}
        />
        <p className="-mt-2 text-xs text-gray-500">
          Each generated task is due at 9:00 AM on its date. Student- and
          family-visible tasks appear in the portals and require a related
          student.
        </p>

        <div className="form-actions">
          <Button icon={template ? undefined : "add"} type="submit" loading={isPending}>
            {template ? "Save Recurring Task" : "Create Recurring Task"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function RecurringTasksCard({
  templates,
  students,
  staff,
  defaultStudentId,
  todayIso,
  showCreate,
  onCloseCreate,
}: {
  templates: RecurringTaskTemplateRow[];
  students: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  defaultStudentId?: string;
  todayIso: string;
  /** The "New recurring task" button lives in the page header. */
  showCreate: boolean;
  onCloseCreate: () => void;
}) {
  const [editing, setEditing] = useState<RecurringTaskTemplateRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  function run(action: () => Promise<{ error?: string; success?: boolean }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        setError(result.error);
        return;
      }
      commitWrite();
    });
  }

  return (
    <div id="recurring" className="mt-6 scroll-mt-6">
      <SectionCard title="Recurring tasks" icon="tasks" headingId="recurring-tasks" count={templates.length || undefined}>
        <p className="-mt-2 mb-4 text-sm text-gray-600">
          Each one adds a task on every occurrence, marked Recurring in the list above.
        </p>
        {error && <Alert className="mb-4">{error}</Alert>}
        {templates.length === 0 ? (
          <SectionEmpty>
            No recurring tasks yet. Use &ldquo;New recurring task&rdquo; to set
            up a weekly or monthly reminder.
          </SectionEmpty>
        ) : (
          <ul className="row-list">
            {templates.map((t) => (
              <li key={t.id} data-testid="recurring-task-row" data-done={!t.active} className="list-row py-3">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{t.title}</span>
                    <StatusChip tone={t.active ? "done" : "muted"}>{t.active ? "Active" : "Paused"}</StatusChip>
                  </p>
                  <p className="meta mt-0.5">
                    {t.cadence_label}
                    {t.active && t.next_occurrence_on && ` · next ${formatDay(t.next_occurrence_on)}`}
                    {t.student_name && ` · for ${t.student_name}`}
                  </p>
                  <p className="meta">
                    Assigned to {t.assigned_to ?? "primary counselor"} · visible to{" "}
                    {(VISIBILITY_SHORT_LABELS[t.visibility_scope] ?? t.visibility_scope).toLowerCase()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button size="sm" variant="ghost" icon="edit" type="button" onClick={() => setEditing(t)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={t.active ? "close" : "refresh"}
                    type="button"
                    onClick={() => run(() => setRecurringTaskActive(t.id, !t.active))}
                  >
                    {t.active ? "Pause" : "Resume"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="archive"
                    type="button"
                    onClick={() => run(() => archiveRecurringTask(t.id))}
                  >
                    Archive
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {showCreate && (
        <RecurringTaskModal
          key="create"
          open
          onClose={onCloseCreate}
          students={students}
          staff={staff}
          defaultStudentId={defaultStudentId}
          todayIso={todayIso}
        />
      )}
      {editing && (
        <RecurringTaskModal
          key={editing.id}
          open
          onClose={() => setEditing(null)}
          template={editing}
          students={students}
          staff={staff}
          todayIso={todayIso}
        />
      )}
    </div>
  );
}
