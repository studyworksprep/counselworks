"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { loadConversationMessages, sendMessage } from "@/lib/actions/messages";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";

type Detail = NonNullable<Awaited<ReturnType<typeof loadConversationMessages>>>;

const POLL_MS = 20000;
const LOAD_ERROR = "This conversation didn't load. Check your connection and try again.";
const SEND_ERROR = "Your message wasn't sent. Check your connection and try again.";

/**
 * The open conversation on a Messages page: loading, sending, and light
 * polling so replies appear without a reload.
 */
export function useConversation() {
  const router = useRouter();
  const commitWrite = useWriteRefresh();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Newest message seen per conversation, so its unread badge clears at once. */
  const [seen, setSeen] = useState<Record<string, string>>({});
  const [now, setNow] = useState(() => Date.now());
  // The conversation on screen. A slow response for another one is dropped.
  const wanted = useRef<string | null>(null);

  const load = useCallback(async (id: string): Promise<boolean> => {
    const data = await loadConversationMessages(id).catch(() => null);
    if (wanted.current !== id || !data) return !!data;
    setDetail(data);
    setError(null);
    const newest = data.messages[data.messages.length - 1];
    if (newest) setSeen((prev) => ({ ...prev, [id]: newest.sent_at }));
    return true;
  }, []);

  const open = useCallback(
    async (id: string) => {
      wanted.current = id;
      setActiveId(id);
      setDetail(null);
      setError(null);
      const loaded = await load(id);
      if (wanted.current !== id) return;
      if (!loaded) setError(LOAD_ERROR);
      else commitWrite(); // the sidebar's unread count
    },
    [load, commitWrite]
  );

  const close = useCallback(() => {
    wanted.current = null;
    setActiveId(null);
    setDetail(null);
    setError(null);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
      router.refresh();
      if (activeId) void load(activeId);
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [activeId, load, router]);

  /** Sends to the open conversation; resolves to what went wrong, or null. */
  async function send(body: string): Promise<string | null> {
    const id = activeId;
    if (!id) return null;
    const tempId = `temp-${Date.now()}`;
    setNow(Date.now());
    setDetail((prev) =>
      prev?.id === id
        ? {
            ...prev,
            messages: [
              ...prev.messages,
              {
                id: tempId,
                body,
                sent_at: new Date().toISOString(),
                edited_at: null,
                sender_id: prev.current_user_id,
                sender_name: "You",
                is_mine: true,
                attachments: [],
              },
            ],
          }
        : prev
    );
    const result = await sendMessage(id, body).catch(() => ({ error: SEND_ERROR }));
    if ("error" in result && result.error) {
      setDetail((prev) =>
        prev?.id === id
          ? { ...prev, messages: prev.messages.filter((m) => m.id !== tempId) }
          : prev
      );
      return result.error;
    }
    await load(id);
    commitWrite();
    return null;
  }

  /** After an attachment, which sends itself. */
  async function reload() {
    if (activeId) await load(activeId);
    commitWrite();
  }

  return { activeId, detail, error, seen, now, open, close, send, reload };
}

export type OpenConversation = ReturnType<typeof useConversation>;
