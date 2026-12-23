"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * The viewer's own time zone, for clock times such as when a message was
 * sent. The server cannot know it, so the first paint uses `fallback` (the
 * firm's zone) and hydration still matches.
 */
export function useViewerTimezone(fallback: string): string {
  return useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || fallback,
    () => fallback
  );
}
