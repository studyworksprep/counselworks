"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { getDocumentDownloadUrl } from "@/lib/actions/documents";

/** Opens a document through a signed link; access is checked on the server. */
export function DownloadButton({
  documentId,
  title,
  className,
}: {
  documentId: string;
  /** Names the file for assistive technology when several are listed. */
  title?: string;
  className?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleDownload() {
    startTransition(async () => {
      const result = await getDocumentDownloadUrl(documentId);
      setError("error" in result ? result.error ?? null : null);
      if ("url" in result && result.url) {
        window.open(result.url, "_blank");
      }
    });
  }

  return (
    <div className={className}>
      <Button
        icon="download"
        variant="outline"
        size="sm"
        onClick={handleDownload}
        loading={isPending}
        aria-label={title ? `Download ${title}` : undefined}
      >
        Download
      </Button>
      {error && <p role="alert" className="mt-1 text-xs text-danger-700">{error}</p>}
    </div>
  );
}
