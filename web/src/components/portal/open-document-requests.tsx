"use client";

import { useState, useTransition } from "react";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { SectionCard } from "@/components/cards/section-card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { uploadDocument } from "@/lib/actions/documents";
import { cn, formatCalendarDate } from "@/lib/utils";
import type { DocumentRequestRow } from "@/lib/db/queries";

/**
 * Portal surface for open document requests (fix plan 10.5). Uploading
 * against a request marks it fulfilled and notifies the requesting counselor.
 */
export function OpenDocumentRequests({
  requests,
  taskId,
  todayIso,
  showStudent = true,
}: {
  requests: DocumentRequestRow[];
  /** Today on the firm's calendar; when given, late requests are marked. */
  todayIso?: string;
  /** Name the student on each row; off where the page is about one student. */
  showStudent?: boolean;
  taskId?: string;
}) {
  const [active, setActive] = useState<DocumentRequestRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  if (requests.length === 0) return null;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await uploadDocument(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      commitWrite(() => setActive(null));
    });
  }

  return (
    <>
      <SectionCard
        title={`Your counselor is waiting on ${requests.length === 1 ? "a document" : `${requests.length} documents`}`}
        icon="due"
        headingId="document-requests"
      >
        <ul className="row-list">
          {requests.map((r) => {
            const day = r.due_at?.slice(0, 10) ?? null;
            const overdue = !!day && !!todayIso && day < todayIso;
            return (
              <li
                id={`request-${r.id}`}
                key={r.id}
                className={cn(
                  "list-row scroll-mt-24",
                  overdue ? "border-danger-200 bg-danger-50/50" : "border-warning-200 bg-warning-50"
                )}
              >
                {day && (
                  <span className="date-tile" data-tone={overdue ? "danger" : "warning"} aria-hidden="true">
                    <span>{formatCalendarDate(day, "MMM")}</span>
                    <span>{formatCalendarDate(day, "d")}</span>
                  </span>
                )}
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">{r.title}</p>
                  <p className="meta mt-0.5">
                    {showStudent && r.student_name && <span className="font-medium">For {r.student_name} · </span>}
                    Requested by {r.requested_by}
                    {day && <> · Due {formatCalendarDate(day)}</>}
                    {overdue && <span className="font-semibold text-danger-700"> · Overdue</span>}
                  </p>
                  {r.note && <p className="mt-1 text-xs text-gray-700">{r.note}</p>}
                </div>
                <Button
                  icon="upload"
                  size="sm"
                  className={cn("sm:ml-0", day && "ml-15")}
                  onClick={() => {
                    setError(null);
                    setActive(r);
                  }}
                >
                  Upload
                </Button>
              </li>
            );
          })}
        </ul>
      </SectionCard>

      <Modal
        open={active !== null}
        onClose={() => !isPending && setActive(null)}
        title={active ? `Upload: ${active.title}` : "Upload"}
        description="Your file goes straight to your counseling team."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          {taskId && <input type="hidden" name="task_id" value={taskId} />}
          {active && (
            <>
              <input type="hidden" name="request_id" value={active.id} />
              <input type="hidden" name="title" value={active.title} />
              <input type="hidden" name="category" value={active.category} />
              {active.student_id && (
                <input
                  type="hidden"
                  name="student_id"
                  value={active.student_id}
                />
              )}
            </>
          )}
          <label className="block">
            <span className="field-label">File *</span>
            <input
              type="file"
              name="file"
              required
              className="block w-full text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-700 hover:file:bg-primary-100"
            />
          </label>
          <div className="form-actions">
            <Button icon="upload" type="submit" loading={isPending}>
              Upload
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setActive(null)}
              disabled={isPending}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
