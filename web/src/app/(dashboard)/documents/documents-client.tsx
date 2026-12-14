"use client";

import { useState, useTransition, useRef } from "react";
import { useDebouncedFilter } from "@/lib/hooks/use-debounced-filter";
import { format, parseISO } from "date-fns";
import { PageShell } from "@/components/layout/page-shell";
import { EmbeddedShell } from "@/components/layout/embedded-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/tables/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import {
  uploadDocument,
  getDocumentDownloadUrl,
  archiveDocument,
} from "@/lib/actions/documents";
import { DocumentRequestsPanel } from "@/components/documents/document-requests-panel";
import { VersionHistoryButton } from "@/components/documents/version-history-button";
import type { DocumentRequestRow } from "@/lib/db/queries";
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY_LABELS,
} from "@/lib/constants/documents";
import { humanizeToken } from "@/lib/utils";
import {
  TASK_VISIBILITY_OPTIONS,
  VISIBILITY_SHORT_LABELS,
} from "@/lib/constants/tasks";

interface DocumentRow {
  id: string;
  title: string;
  category: string;
  mime_type: string;
  file_size_bytes: number | null;
  storage_key: string;
  visibility_scope: string;
  created_at: string;
  student_name: string | null;
  uploaded_by: string;
}

function formatFileSize(bytes: number | null) {
  if (bytes == null) return "--";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------------------------------------------------------------------
// Upload Modal
// ---------------------------------------------------------------------------
function UploadModal({
  open,
  onClose,
  students,
  defaultStudentId,
}: {
  open: boolean;
  onClose: () => void;
  students: { id: string; name: string }[];
  /** Pre-selected student (the student workspace, 13.0). */
  defaultStudentId?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await uploadDocument(formData);
      if (result.error) {
        setError(result.error);
      } else {
        setFileName(null);
        onClose();
      }
    });
  }

  function handleClose() {
    setError(null);
    setFileName(null);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Upload Document"
      description="Upload a file associated with a student or the firm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}

        <div>
          <label className="field-label">
            File *
          </label>
          <div
            onClick={() => fileRef.current?.click()}
            className="cursor-pointer rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 text-center transition-colors hover:border-primary-400 hover:bg-primary-50"
          >
            <input
              ref={fileRef}
              type="file"
              name="file"
              required
              className="hidden"
              onChange={(e) =>
                setFileName(e.target.files?.[0]?.name ?? null)
              }
            />
            {fileName ? (
              <p className="text-sm text-gray-900 font-medium">{fileName}</p>
            ) : (
              <p className="flex items-center justify-center gap-2 text-sm text-gray-600">
                <Icon name="upload" className="h-5 w-5 text-primary-600" />
                Click to select a file
              </p>
            )}
          </div>
        </div>

        <Input
          name="title"
          label="Title"
          placeholder="Optional — defaults to file name"
        />

        <div className="grid grid-cols-2 gap-4">
          <Select
            name="category"
            label="Category"
            required
            placeholder="Select category"
            options={[...DOCUMENT_CATEGORIES]}
          />
          <Select
            name="visibility_scope"
            label="Visibility"
            options={[...TASK_VISIBILITY_OPTIONS]}
          />
        </div>

        <Select
          name="student_id"
          label="Related Student"
          placeholder="None (firm-level document)"
          defaultValue={defaultStudentId}
          options={students.map((s) => ({ value: s.id, label: s.name }))}
        />

        <div className="form-actions">
          <Button icon="upload" type="submit" loading={isPending}>
            Upload
          </Button>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export function DocumentsClient({
  documents,
  pagination,
  requests,
  students,
  embed,
}: {
  documents: DocumentRow[];
  pagination: { page: number; pageSize: number; total: number };
  requests: DocumentRequestRow[];
  students: { id: string; name: string }[];
  /**
   * Inside a student or family workspace (fix plan 13.0): filters push to
   * the workspace's own route, uploads default to the student when there
   * is one, and the workspace layout provides the header.
   */
  embed?: { basePath: string; studentId?: string };
}) {
  const { searchParams, setParam, setSearchParamDebounced, setParams } =
    useDebouncedFilter(embed?.basePath ?? "/documents");
  const Shell = embed ? EmbeddedShell : PageShell;
  const sortParam = searchParams.get("sort");
  const dirParam = searchParams.get("dir") === "desc" ? "desc" : "asc";
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [, startTransition] = useTransition();

  async function handleDownload(docId: string) {
    const result = await getDocumentDownloadUrl(docId);
    if (result.url) {
      window.open(result.url, "_blank");
    }
  }

  function handleDelete(docId: string) {
    startTransition(async () => {
      await archiveDocument(docId);
    });
  }

  const columns: Column<DocumentRow>[] = [
    {
      key: "title",
      header: "Document",
      sortValue: (row) => row.title,
      render: (row) => (
        <div>
          <span id={`document-${row.id}`} className="font-medium text-gray-900">{row.title}</span>
          <p className="text-xs text-gray-500 mt-0.5">
            {formatFileSize(row.file_size_bytes)}
          </p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      sortValue: (row) => row.category,
      render: (row) => (
        <Badge variant="default">
          {DOCUMENT_CATEGORY_LABELS[row.category] ?? humanizeToken(row.category)}
        </Badge>
      ),
    },
    {
      // Derived from a join — not server-sortable (fix plan 11.1).
      key: "student_name",
      header: "Student",
      render: (row) => (
        <span className="text-gray-600">{row.student_name ?? "--"}</span>
      ),
    },
    {
      key: "uploaded_by",
      header: "Uploaded By",
      render: (row) => (
        <span className="text-gray-600">{row.uploaded_by}</span>
      ),
    },
    {
      key: "created_at",
      header: "Date",
      sortValue: (row) => row.created_at,
      render: (row) => (
        <span className="text-gray-600 text-sm">
          {format(parseISO(row.created_at), "MMM d, yyyy")}
        </span>
      ),
    },
    {
      key: "visibility_scope",
      header: "Visibility",
      render: (row) => (
        <Badge variant="outline" className="whitespace-nowrap">
          {VISIBILITY_SHORT_LABELS[row.visibility_scope] ??
            humanizeToken(row.visibility_scope)}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (row) => (
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" icon="download" className="px-2 py-1 text-xs" onClick={() => handleDownload(row.id)}>
            Download
          </Button>
          <VersionHistoryButton documentId={row.id} documentTitle={row.title} />
          <Button size="sm" variant="ghost" icon="delete" className="px-2 py-1 text-xs text-gray-600 hover:text-danger-700" onClick={() => handleDelete(row.id)}>
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Shell
      title="Documents"
      description="Manage files and documents"
      actions={
        <Button icon="upload" onClick={() => setShowUploadModal(true)}>
          Upload Document
        </Button>
      }
    >
      <div className="mb-6">
        <DocumentRequestsPanel requests={requests} students={students} />
      </div>

      <Card>
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-4">
            <Input
              placeholder="Search documents..."
              defaultValue={searchParams.get("search") ?? ""}
              onChange={(e) => setSearchParamDebounced("search", e.target.value)}
              className="max-w-xs"
            />
            <Select
              aria-label="Filter by category"
              placeholder="All categories"
              value={searchParams.get("category") ?? ""}
              onChange={(e) => setParam("category", e.target.value)}
              options={[...DOCUMENT_CATEGORIES]}
              className="w-44"
            />
            <span className="text-sm text-gray-500">
              {pagination.total} document{pagination.total !== 1 && "s"}
            </span>
          </div>
        </div>

        {documents.length === 0 ? (
          <EmptyState
            icon={<Icon name="documents" className="h-6 w-6" />}
            title="No documents yet"
            description="Upload documents to organize transcripts, recommendations, essays, and more."
            actionLabel="Upload Document"
            onAction={() => setShowUploadModal(true)}
          />
        ) : (
          <DataTable
            columns={columns}
            data={documents}
            keyExtractor={(d) => d.id}
            server={{
              page: pagination.page,
              pageSize: pagination.pageSize,
              total: pagination.total,
              sort: sortParam
                ? { key: sortParam, dir: dirParam }
                : { key: "created_at", dir: "desc" },
              onPageChange: (p) => setParams({ page: String(p) }),
              onSortChange: (key, dir) =>
                setParams({ sort: key, dir, page: "" }),
            }}
          />
        )}
      </Card>

      <UploadModal
        open={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        students={students}
        defaultStudentId={embed?.studentId}
      />
    </Shell>
  );
}
