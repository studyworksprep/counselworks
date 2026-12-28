"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { StatusChip } from "@/components/ui/status-chip";
import { Modal } from "@/components/modals/modal";
import {
  listDocumentVersions,
  uploadNewDocumentVersion,
} from "@/lib/actions/documents";
import { formatDate } from "@/lib/utils";

interface VersionRow {
  id: string;
  version_number: number;
  created_at: string;
  uploaded_by: string;
}

/**
 * Version history + re-upload (fix plan 10.5). The current file is always
 * the live pointer; superseded files are listed as prior versions.
 */
export function VersionHistoryButton({
  documentId,
  documentTitle,
}: {
  documentId: string;
  documentTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<VersionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function show() {
    setOpen(true);
    setError(null);
    startTransition(async () => {
      const result = await listDocumentVersions(documentId);
      if ("error" in result && result.error) setError(result.error);
      else setVersions(result.versions ?? []);
    });
  }

  function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await uploadNewDocumentVersion(documentId, formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      const refreshed = await listDocumentVersions(documentId);
      if (!("error" in refreshed) || !refreshed.error) {
        setVersions(refreshed.versions ?? []);
      }
      router.refresh();
    });
  }

  return (
    <>
      <Button size="sm" variant="ghost" icon="due" onClick={show}>
        History
      </Button>
      <Modal
        open={open}
        onClose={() => !isPending && setOpen(false)}
        title={documentTitle}
        description="Uploading a new file keeps the earlier versions."
      >
        <div className="space-y-4">
          {error && <Alert>{error}</Alert>}
          {versions === null ? (
            <p className="py-2 text-sm text-gray-500">Loading…</p>
          ) : (
            <ul className="row-list">
              <li className="list-row">
                <span className="text-sm font-semibold text-gray-900">Current version</span>
                <StatusChip tone="done">In use</StatusChip>
              </li>
              {versions.map((v) => (
                <li key={v.id} className="list-row">
                  <span className="text-sm text-gray-700">Version {v.version_number}</span>
                  <span className="meta">
                    {formatDate(v.created_at)} · {v.uploaded_by}
                  </span>
                </li>
              ))}
              {versions.length === 0 && <li className="meta px-1">No earlier versions.</li>}
            </ul>
          )}

          <form onSubmit={handleUpload} className="space-y-3 border-t border-gray-200 pt-4">
            <label htmlFor={`version-${documentId}`} className="field-label">
              Upload new version
            </label>
            <input
              id={`version-${documentId}`}
              type="file"
              name="file"
              required
              className="block w-full text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-700 hover:file:bg-primary-100"
            />
            <Button icon="upload" type="submit" size="sm" loading={isPending}>
              Upload Version
            </Button>
          </form>
        </div>
      </Modal>
    </>
  );
}
