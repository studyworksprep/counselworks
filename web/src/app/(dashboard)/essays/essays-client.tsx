"use client";
import { LinkButton } from "@/components/ui/link-button";


import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useDebouncedFilter } from "@/lib/hooks/use-debounced-filter";
import { format, parseISO } from "date-fns";
import { PageShell } from "@/components/layout/page-shell";
import { EmbeddedShell } from "@/components/layout/embedded-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/cards/stat-card";
import { WordMeter } from "@/components/essays/word-meter";
import { Icon, type IconName } from "@/components/ui/icon";
import type { AreaTone } from "@/components/ui/area-tones";
import { StatusChip } from "@/components/ui/status-chip";
import { Textarea } from "@/components/ui/textarea";
import { RowLink } from "@/components/tables/row-link";
import { DataTable, type Column } from "@/components/tables/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { createEssayDraft } from "@/lib/actions/essays";
import { listStudentCollegesForSelect } from "@/lib/actions/colleges";
import {
  ESSAY_STATUSES,
  ESSAY_STATUS_LABELS,
  ESSAY_STATUS_TONES,
  ESSAY_TYPE_LABELS,
} from "@/lib/constants/essays";
import { PromptBankModal } from "./prompt-bank-modal";
import type { EssayPromptRow } from "@/lib/db/queries";

interface EssayRow {
  id: string;
  title: string;
  essay_type: string;
  status: string;
  prompt_text: string | null;
  word_count: number;
  word_count_target: number | null;
  current_version_number: number;
  visibility_scope: string;
  created_at: string;
  updated_at: string;
  student_id: string;
  student_name: string;
  created_by: string;
}

// ---------------------------------------------------------------------------
// Create Essay Modal
// ---------------------------------------------------------------------------
function CreateEssayModal({
  open,
  onClose,
  students,
}: {
  open: boolean;
  onClose: () => void;
  students: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await createEssayDraft(formData);
      if (result.error) {
        setError(result.error);
      } else if (result.id) {
        onClose();
        router.push(`/essays/${result.id}`);
      }
    });
  }

  const [collegeOptions, setCollegeOptions] = useState<
    { id: string; name: string }[]
  >([]);
  const [, startLoadingColleges] = useTransition();

  function handleStudentChange(studentId: string) {
    setCollegeOptions([]);
    if (!studentId) return;
    startLoadingColleges(async () => {
      const result = await listStudentCollegesForSelect(studentId);
      if ("error" in result) setError("The student's colleges didn't load. You can link one later from the essay.");
      else setCollegeOptions(result.colleges);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Essay Draft"
      description="Create a new essay for a student"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}

        <Select
          id="new-essay-student_id"
          name="student_id"
          label="Student"
          required
          placeholder="Select a student"
          options={students.map((s) => ({ value: s.id, label: s.name }))}
          onChange={(e) => handleStudentChange(e.target.value)}
        />

        <Select
          id="new-essay-visibility_scope"
          name="visibility_scope"
          label="Visible to"
          options={[
            { value: "student", label: "Student (they can write & edit)" },
            { value: "family", label: "Student + family" },
            { value: "staff", label: "Staff only (internal draft)" },
          ]}
        />

        <Select
          id="new-essay-student_college_id"
          name="student_college_id"
          label="For college (optional)"
          placeholder={
            collegeOptions.length > 0
              ? "Select a college"
              : "Select a student first"
          }
          options={collegeOptions.map((c) => ({ value: c.id, label: c.name }))}
        />

        <Input
          id="new-essay-title"
          name="title"
          label="Title"
          placeholder="e.g. Common App Personal Statement"
        />

        <Select
          id="new-essay-essay_type"
          name="essay_type"
          label="Essay Type"
          required
          options={Object.entries(ESSAY_TYPE_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />

        <Textarea
          id="new-essay-prompt"
          name="prompt_text"
          label="Prompt"
          rows={3}
          placeholder="Paste the essay prompt here..."
        />

        <Input
          id="new-essay-word_count_target"
          name="word_count_target"
          label="Word Limit"
          type="number"
          placeholder="e.g. 650"
        />

        <div className="form-actions">
          <Button icon="add" type="submit" loading={isPending}>
            Create Draft
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** How each essay status reads in the summary row above the list. */
const STATUS_SUMMARY: Record<string, { icon: IconName; tone: AreaTone }> = {
  draft: { icon: "edit", tone: "slate" },
  in_review: { icon: "preview", tone: "indigo" },
  revision_requested: { icon: "undo", tone: "amber" },
  approved: { icon: "approve", tone: "emerald" },
  final: { icon: "check", tone: "teal" },
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
export function EssaysClient({
  essays,
  students,
  prompts = [],
  colleges = [],
  embed,
}: {
  essays: EssayRow[];
  students: { id: string; name: string }[];
  prompts?: EssayPromptRow[];
  colleges?: { id: string; name: string }[];
  /**
   * Inside the student workspace (fix plan 13.0): filters push to the
   * student's own route, the student filter is hidden (the `students`
   * list then holds just this student, so the create modal's select is
   * effectively fixed), and the workspace layout provides the header.
   */
  embed?: { studentId: string; basePath: string };
}) {
  const { searchParams, setParam, setSearchParamDebounced, navigate } =
    useDebouncedFilter(embed?.basePath ?? "/essays");
  const Shell = embed ? EmbeddedShell : PageShell;
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPromptBank, setShowPromptBank] = useState(false);

  const filtered = ["search", "status", "essay_type", "student_id"].some((key) => searchParams.get(key));

  const allColumns: Column<EssayRow>[] = [
    {
      key: "title",
      header: "Essay",
      sortValue: (row) => row.title,
      render: (row) => (
        <div>
          <RowLink href={`/essays/${row.id}`} onNavigate={navigate}>{row.title}</RowLink>
          <p className="meta">{ESSAY_TYPE_LABELS[row.essay_type] ?? row.essay_type}</p>
        </div>
      ),
    },
    {
      key: "student_name",
      header: "Student",
      sortValue: (row) => row.student_name,
      render: (row) => (
        <span className="text-gray-700">{row.student_name}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (row) => row.status,
      render: (row) => (
        <StatusChip tone={ESSAY_STATUS_TONES[row.status] ?? "neutral"}>
          {ESSAY_STATUS_LABELS[row.status] ?? row.status}
        </StatusChip>
      ),
    },
    {
      key: "word_count",
      header: "Words",
      align: "right",
      sortValue: (row) => row.word_count,
      render: (row) => (
        <span className="inline-flex flex-col items-end text-gray-700">
          <span className="tabular-nums">
            {row.word_count}
            {row.word_count_target && (
              <span className="text-gray-500"> / {row.word_count_target}</span>
            )}
          </span>
          {row.word_count_target ? (
            <WordMeter count={row.word_count} limit={row.word_count_target} className="mt-1 w-20" />
          ) : null}
        </span>
      ),
    },
    {
      key: "current_version_number",
      header: "Version",
      render: (row) => (
        <span className="text-gray-700">v{row.current_version_number}</span>
      ),
    },
    {
      key: "updated_at",
      header: "Updated",
      sortValue: (row) => row.updated_at,
      render: (row) => (
        <span className="whitespace-nowrap text-gray-700">
          {format(parseISO(row.updated_at), "MMM d, yyyy")}
        </span>
      ),
    },
  ];

  // The student workspace is one student, so the column would only repeat.
  const columns = embed ? allColumns.filter((c) => c.key !== "student_name") : allColumns;

  // The list arrives already filtered by status, so the per-status counts
  // are only meaningful (and only shown) when no status filter is applied.
  const statusFilter = searchParams.get("status");
  const statusCounts: Record<string, number> = {};
  for (const e of essays) statusCounts[e.status] = (statusCounts[e.status] ?? 0) + 1;
  const statusHref = (status: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("status", status);
    return `${embed?.basePath ?? "/essays"}?${params}`;
  };

  return (
    <Shell
      title="Essays"
      description="Drafts, feedback and revisions"
      actions={
        <div className="flex flex-wrap gap-2">
          <LinkButton variant="outline" icon="colleges" href="/essays/library">College Library</LinkButton>
          <Button icon="essays" variant="outline" onClick={() => setShowPromptBank(true)}>
            Prompt Bank
          </Button>
          <Button icon="add" onClick={() => setShowCreateModal(true)}>New Essay</Button>
        </div>
      }
    >
      {!statusFilter && essays.length > 0 && (
        <nav
          aria-label="Essays by status"
          className="mb-5 grid auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
        >
          {ESSAY_STATUSES.map((s) => (
            <StatCard
              key={s.value}
              title={s.label}
              value={statusCounts[s.value] ?? 0}
              icon={STATUS_SUMMARY[s.value]?.icon}
              tone={STATUS_SUMMARY[s.value]?.tone}
              href={statusHref(s.value)}
            />
          ))}
        </nav>
      )}
      <Card>
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="search"
              aria-label="Search essays"
              placeholder="Search essays..."
              defaultValue={searchParams.get("search") ?? ""}
              onChange={(e) => setSearchParamDebounced("search", e.target.value)}
              className="sm:max-w-xs"
            />
            <Select
              aria-label="Filter by status"
              placeholder="All statuses"
              value={searchParams.get("status") ?? ""}
              onChange={(e) => setParam("status", e.target.value)}
              options={ESSAY_STATUSES.map((s) => ({
                value: s.value,
                label: s.label,
              }))}
              className="w-44"
            />
            <Select
              aria-label="Filter by essay type"
              placeholder="All types"
              value={searchParams.get("essay_type") ?? ""}
              onChange={(e) => setParam("essay_type", e.target.value)}
              options={Object.entries(ESSAY_TYPE_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
              className="w-44"
            />
            {!embed && (
              <Select
                aria-label="Filter by student"
                placeholder="All students"
                value={searchParams.get("student_id") ?? ""}
                onChange={(e) => setParam("student_id", e.target.value)}
                options={students.map((s) => ({ value: s.id, label: s.name }))}
                className="w-44"
              />
            )}
            <p className="meta ml-auto">
              {essays.length} essay{essays.length !== 1 && "s"}
            </p>
          </div>
        </div>

        {essays.length === 0 ? (
          <EmptyState
            icon={<Icon name="essays" className="h-6 w-6" />}
            title={filtered ? "No essays match" : "No essays yet"}
            description={
              filtered
                ? "Try a different search or filter."
                : "Start a draft here, or add a college to a student's list to bring in its required prompts."
            }
            actionLabel={filtered ? undefined : "New Essay"}
            onAction={() => setShowCreateModal(true)}
          />
        ) : (
          <DataTable
            responsiveCards
            columns={columns}
            data={essays}
            keyExtractor={(e) => e.id}
            initialSort={{ key: "updated_at", dir: "desc" }}
          />
        )}
      </Card>

      <CreateEssayModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        students={students}
      />

      <PromptBankModal
        open={showPromptBank}
        onClose={() => setShowPromptBank(false)}
        prompts={prompts}
        students={students}
        colleges={colleges}
      />
    </Shell>
  );
}
