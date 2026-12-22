"use client";

import { useState, useTransition } from "react";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { uploadDocument } from "@/lib/actions/documents";
import { PORTAL_UPLOAD_CATEGORIES } from "@/lib/constants/documents";

/**
 * Portal document upload (student & family portals). Uploads land as
 * family-visible documents on the student's record — the server pins the
 * scope regardless of what the client sends.
 */
export function PortalUploadButton({
  students,
}: {
  /** Parent portal passes the children to pick from; student portal omits. */
  students?: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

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
      commitWrite(() => setOpen(false));
    });
  }

  return (
    <>
      <Button icon="upload" size="sm" onClick={() => setOpen(true)}>
        Upload Document
      </Button>
      <Modal
        open={open}
        onClose={() => !isPending && setOpen(false)}
        title="Upload a document"
        description="Share a transcript, score report, or other file with your counselor."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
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
          <Input id="portal-upload-title" name="title" label="Title" placeholder="Defaults to file name" />
          <Select
            id="portal-upload-category"
            name="category"
            label="Category"
            options={[...PORTAL_UPLOAD_CATEGORIES]}
          />
          {students && students.length > 0 && (
            <Select
              id="portal-upload-student"
              name="student_id"
              label="Student"
              options={students.map((s) => ({ value: s.id, label: s.name }))}
            />
          )}
          <div className="form-actions">
            <Button icon="upload" type="submit" loading={isPending}>
              Upload
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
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
