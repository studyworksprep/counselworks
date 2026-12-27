"use client";

import { ApplyPlan } from "@/components/workflows/apply-plan";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { useDebouncedFilter } from "@/lib/hooks/use-debounced-filter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusChip } from "@/components/ui/status-chip";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { Textarea } from "@/components/ui/textarea";
import { DataTable, type Column } from "@/components/tables/data-table";
import { RowLink } from "@/components/tables/row-link";
import { LinkButton } from "@/components/ui/link-button";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { bulkCreateTasks } from "@/lib/actions/bulk";
import {
  STUDENT_STATUSES,
  STUDENT_STATUS_CHIPS,
  STUDENT_STATUS_LABELS,
  type StudentStatus,
} from "@/lib/constants/students";
import { TASK_VISIBILITY_OPTIONS } from "@/lib/constants/tasks";

interface StudentRow {
  id: string;
  first_name: string;
  last_name: string;
  graduation_year: number;
  school_name: string | null;
  status: string;
  counselor_name: string | null;
}

// ---------------------------------------------------------------------------
// Bulk operation modals (fix plan 10.8)
// ---------------------------------------------------------------------------
function BulkWorkflowModal({
  open,
  onClose,
  studentIds,
  templates,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  studentIds: string[];
  templates: { id: string; name: string }[];
  onDone: (summary: string) => void;
}) {
  return <Modal open={open} onClose={onClose} size="xl" trapFocus title={`Apply plan to ${studentIds.length} students`}>
    <ApplyPlan studentIds={studentIds} templates={templates} onCancel={onClose} onDone={()=>{onDone("Plans saved. Existing copies were reused unless a repeat was requested.");onClose();}}/>
  </Modal>;
}

function BulkTaskModal({
  open,
  onClose,
  studentIds,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  studentIds: string[];
  onDone: (summary: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await bulkCreateTasks(studentIds, formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      if ("created" in result) {
        onDone(`Task created for ${result.created} students`);
      }
      onClose();
    });
  }

  return (
    <Modal
      open={open}
      onClose={() => !isPending && onClose()}
      title={`Create a task for ${studentIds.length} students`}
      description="Each selected student gets their own copy of this task."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Input
          name="title"
          label="Title *"
          required
          placeholder="e.g. Send final transcript"
        />
        <Textarea name="description" label="Description" rows={2} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input name="due_at" label="Due date" type="date" />
          <Select
            name="visibility_scope"
            label="Visibility"
            options={TASK_VISIBILITY_OPTIONS.map((o) => ({
              value: o.value,
              label: o.label,
            }))}
          />
        </div>
        <div className="form-actions">
          <Button icon="add" type="submit" loading={isPending}>
            Create Tasks
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Hidden in a narrow list, where the name cell carries the same facts. */
const WIDE_ONLY = "hidden @2xl:table-cell";

const STATUS_TABS = [{ value: "", label: "All current" }, ...STUDENT_STATUSES];

export function StudentsClient({
  students,
  pagination,
  canCreate,
  workflowTemplates = [],
}: {
  students: StudentRow[];
  pagination: { page: number; pageSize: number; total: number };
  canCreate: boolean;
  workflowTemplates?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const { searchParams, setParam, setSearchParamDebounced, setParams, navigate } =
    useDebouncedFilter("/students");
  const sortParam = searchParams.get("sort");
  const dirParam = searchParams.get("dir") === "desc" ? "desc" : "asc";
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showWorkflowModal, setShowWorkflowModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [bulkResult, setBulkResult] = useState<string | null>(null);

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 6 }, (_, i) => ({
    value: String(currentYear + i),
    label: `Class of ${currentYear + i}`,
  }));

  const status = searchParams.get("status") ?? "";
  const filtered = !!(searchParams.get("search") || status || searchParams.get("year"));

  const allSelected =
    students.length > 0 && students.every((s) => selected.has(s.id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Acts on this page only, so a selection made on another page is kept. */
  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const { id } of students) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function handleBulkDone(summary: string) {
    setBulkResult(summary);
    setSelected(new Set());
    router.refresh();
  }

  const columns: Column<StudentRow>[] = [
    {
      key: "select",
      header: "",
      headerCell: (
        <input
          type="checkbox"
          checked={allSelected}
          onChange={toggleAll}
          aria-label="Select all students on this page"
        />
      ),
      className: "w-10",
      render: (row) => (
        <span onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={selected.has(row.id)}
            onChange={() => toggle(row.id)}
            aria-label={`Select ${row.first_name} ${row.last_name}`}
          />
        </span>
      ),
    },
    {
      key: "name",
      header: "Student",
      sortValue: (row) => `${row.last_name} ${row.first_name}`,
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="hidden @md:block">
            <Avatar firstName={row.first_name} lastName={row.last_name} size="sm" />
          </span>
          <div className="min-w-0">
            <RowLink href={`/students/${row.id}`} onNavigate={navigate}>
              {`${row.first_name} ${row.last_name}`}
            </RowLink>
            {row.school_name && <p className="meta">{row.school_name}</p>}
            <p className="meta @2xl:hidden">
              Class of {row.graduation_year} · {row.counselor_name ?? "No counselor"}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "graduation_year",
      header: "Class",
      className: WIDE_ONLY,
      sortValue: (row) => row.graduation_year,
      render: (row) => (
        <span className="tabular-nums text-gray-700">{row.graduation_year}</span>
      ),
    },
    {
      key: "counselor_name",
      header: "Counselor",
      className: WIDE_ONLY,
      render: (row) =>
        row.counselor_name ? (
          <span className="text-gray-700">{row.counselor_name}</span>
        ) : (
          <StatusChip tone="attention">Unassigned</StatusChip>
        ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => row.status,
      render: (row) => (
        <StatusChip {...(STUDENT_STATUS_CHIPS[row.status as StudentStatus] ?? { tone: "neutral" })}>
          {STUDENT_STATUS_LABELS[row.status] ?? row.status}
        </StatusChip>
      ),
    },
  ];

  return (
    <PageShell
      title="Students"
      description="Manage your student roster"
      actions={
        canCreate ? (
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton icon="upload" variant="outline" href="/students/import">Import CSV</LinkButton>
            <LinkButton icon="add" href="/students/new">Add Student</LinkButton>
          </div>
        ) : undefined
      }
    >
      {bulkResult && (
        <Alert variant="success" className="mb-4">
          {bulkResult}
        </Alert>
      )}
      <Card>
        <div className="toolbar space-y-3">
          <div className="pill-tabs" role="group" aria-label="Student status">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                className="pill-tab"
                aria-pressed={status === tab.value}
                onClick={() => setParam("status", tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="search"
              aria-label="Search students by name"
              placeholder="Search students..."
              defaultValue={searchParams.get("search") ?? ""}
              onChange={(e) =>
                setSearchParamDebounced("search", e.target.value)
              }
              className="sm:max-w-xs"
            />
            {/* A placeholder is not an accessible name (a11y.spec.ts). */}
            <Select
              aria-label="Filter by graduation year"
              placeholder="All years"
              value={searchParams.get("year") ?? ""}
              onChange={(e) => setParam("year", e.target.value)}
              options={yearOptions}
              className="w-44"
            />
            <p className="meta ml-auto" role="status">
              {pagination.total} {pagination.total === 1 ? "student" : "students"}
            </p>
          </div>
          {selected.size > 0 && (
            <div className="callout callout-info flex flex-wrap items-center gap-2">
              <span className="mr-auto font-semibold">{selected.size} selected</span>
              <Button icon="workflows" size="sm" variant="outline" onClick={() => setShowWorkflowModal(true)}>
                Apply Workflow
              </Button>
              <Button icon="add" size="sm" variant="outline" onClick={() => setShowTaskModal(true)}>
                Create Task
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Clear
              </Button>
            </div>
          )}
        </div>

        {students.length === 0 ? (
          <EmptyState
            icon={<Icon name="students" className="h-6 w-6" />}
            title={filtered ? "No students match" : "No students yet"}
            description={
              filtered
                ? "Try a different name, status or class year."
                : canCreate
                  ? "Add your first student to get started with college counseling."
                  : "Students appear here once an owner or admin assigns them to you."
            }
            actionLabel={canCreate && !filtered ? "Add Student" : undefined}
            actionHref="/students/new"
          />
        ) : (
          <div className="@container">
            <DataTable
              columns={columns}
              data={students}
              keyExtractor={(s) => s.id}
              onRowClick={(s) => navigate(`/students/${s.id}`)}
              server={{
                page: pagination.page,
                pageSize: pagination.pageSize,
                total: pagination.total,
                sort: sortParam
                  ? { key: sortParam, dir: dirParam }
                  : { key: "name", dir: "asc" },
                onPageChange: (p) => setParams({ page: String(p) }),
                onSortChange: (key, dir) =>
                  setParams({ sort: key, dir, page: "" }),
              }}
            />
          </div>
        )}
      </Card>

      <BulkWorkflowModal
        open={showWorkflowModal}
        onClose={() => setShowWorkflowModal(false)}
        studentIds={[...selected]}
        templates={workflowTemplates}
        onDone={handleBulkDone}
      />
      <BulkTaskModal
        open={showTaskModal}
        onClose={() => setShowTaskModal(false)}
        studentIds={[...selected]}
        onDone={handleBulkDone}
      />
    </PageShell>
  );
}
