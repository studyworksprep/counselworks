"use client";

import { useRef, useState } from "react";
import { buttonClasses } from "@/components/ui/button-styles";
import { Icon } from "@/components/ui/icon";
import { getDocumentDownloadUrl } from "@/lib/actions/documents";
import { sendMessageWithAttachment } from "@/lib/actions/messages";

/**
 * Message attachments (fix plan 10.5): chips on bubbles + a paperclip
 * button for the composer. Downloads route through the visibility-checked
 * getDocumentDownloadUrl.
 */

export function AttachmentChips({
  attachments,
  mine,
}: {
  attachments?: { id: string; title: string }[];
  mine: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  if (!attachments || attachments.length === 0) return null;

  async function open(id: string) {
    setError(null);
    const result = await getDocumentDownloadUrl(id).catch(() => null);
    if (result?.url) window.open(result.url, "_blank");
    else setError(result?.error ?? "This file didn't open. Try again.");
  }

  return (
    <div className="mt-1.5 space-y-1 first:mt-0">
      {attachments.map((a) => (
        <button
          type="button"
          key={a.id}
          onClick={() => open(a.id)}
          className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs font-medium ${
            mine
              ? "bg-white/15 text-white hover:bg-white/25"
              : "bg-white text-primary-700 shadow-sm hover:bg-primary-50"
          }`}
        >
          <Icon name="attach" className="h-3.5 w-3.5" />
          <span className="truncate">{a.title}</span>
        </button>
      ))}
      {error && (
        <p role="alert" className={`text-xs ${mine ? "text-white" : "text-danger-700"}`}>
          {error}
        </p>
      )}
    </div>
  );
}

export function AttachFileButton({
  conversationId,
  caption,
  onSent,
  onError,
}: {
  conversationId: string | null;
  /** Current composer text — sent as the attachment's caption. */
  caption: string;
  onSent: () => void;
  onError: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !conversationId) return;
    setBusy(true);
    const formData = new FormData();
    formData.set("file", file);
    formData.set("body", caption);
    const result = await sendMessageWithAttachment(conversationId, formData).catch(() => ({
      error: "The file wasn't sent. Check your connection and try again.",
    }));
    setBusy(false);
    if ("error" in result && result.error) {
      onError(result.error);
      return;
    }
    onSent();
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={handleFile}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy || !conversationId}
        aria-label={busy ? "Sending file" : "Attach a file"}
        title="Attach a file"
        className={buttonClasses({ variant: "outline", className: "h-9 px-2.5" })}
      >
        {busy ? (
          <Icon name="refresh" className="h-4 w-4 animate-spin" />
        ) : (
          <Icon name="attach" className="h-4 w-4" />
        )}
      </button>
    </>
  );
}
