"use client";

import { useState, useTransition } from "react";
import { SectionCard } from "@/components/cards/section-card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import {
  rotateCalendarFeedToken,
  disableCalendarFeed,
} from "@/lib/actions/calendar-feed";
import { updateCalendarFeedsEnabled } from "@/lib/actions/settings";

/**
 * Personal ICS feed management (fix plan 10.7) — mounted in Settings for
 * every staff member. Subscribe-only: external apps read, never write.
 * Admins also get the firm-wide kill switch (fix plan 11.5).
 */
export function CalendarFeedCard({
  token,
  feedsEnabled = true,
  isAdmin = false,
  adminOnly = false,
}: {
  token: string | null;
  feedsEnabled?: boolean;
  isAdmin?: boolean;
  adminOnly?: boolean;
}) {
  const confirmDialog = useConfirm();
  const [current, setCurrent] = useState(token);
  const [firmEnabled, setFirmEnabled] = useState(feedsEnabled);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  function toggleFirm(enabled: boolean) {
    setError(null);
    setFirmEnabled(enabled);
    startTransition(async () => {
      const result = await updateCalendarFeedsEnabled(enabled);
      if ("error" in result && result.error) {
        setError(result.error);
        setFirmEnabled(!enabled); // revert on failure
      }
    });
  }

  const feedUrl = current
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/api/calendar-feed/${current}`
    : null;

  async function handleRotate() {
    if (
      current &&
      !(await confirmDialog({
        title: "Replace this link?",
        body: "Calendars using the old link stop updating until you add the new one.",
        confirmLabel: "Replace link",
      }))
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await rotateCalendarFeedToken();
      if ("error" in result && result.error) setError(result.error);
      else if ("token" in result) setCurrent(result.token);
    });
  }

  async function handleDisable() {
    if (
      !(await confirmDialog({
        title: "Turn off your calendar feed?",
        body: "Calendars using the link stop updating.",
        destructive: true,
        confirmLabel: "Turn off",
      }))
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await disableCalendarFeed();
      if ("error" in result && result.error) setError(result.error);
      else setCurrent(null);
    });
  }

  async function handleCopy() {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl);
    } catch {
      setError("Couldn’t copy the link. Select it and copy it yourself.");
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <SectionCard
      title={adminOnly ? "Calendar feed policy" : "Calendar feed"}
      icon="calendar"
      headingId={adminOnly ? "calendar-feed-policy" : "calendar-feed"}
    >
      {!adminOnly && (
        <p className="mb-4 text-sm text-gray-600">
          See your CounselWorks meetings in Google Calendar, Apple Calendar or Outlook. Read-only.
        </p>
      )}
        <div className="space-y-3">
          {error && <Alert>{error}</Alert>}

          {isAdmin && (
            <label className="option-card">
              <input
                type="checkbox"
                checked={firmEnabled}
                onChange={(e) => toggleFirm(e.target.checked)}
                disabled={isPending}
              />
              Allow staff to publish calendar feeds (firm-wide)
            </label>
          )}

          {!adminOnly && (!firmEnabled ? (
            <p className="inset text-sm text-gray-600">
              Calendar feeds are turned off for your firm
              {isAdmin ? " — enable the setting above to publish yours." : "."}
            </p>
          ) : current ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <code className="inset min-w-0 flex-1 basis-52 break-all text-xs text-gray-700">
                  {feedUrl}
                </code>
                <Button icon={copied ? "check" : "copy"} size="sm" variant="outline" onClick={handleCopy}>
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <p className="meta">
                Anyone with this link can read your meeting schedule. Replace it if it gets out.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button icon="refresh"
                  size="sm"
                  variant="outline"
                  onClick={handleRotate}
                  loading={isPending}
                >
                  Replace link
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleDisable}
                  disabled={isPending}
                >
                  Turn off
                </Button>
              </div>
            </>
          ) : (
            <Button icon="calendar" size="sm" onClick={handleRotate} loading={isPending}>
              Turn on calendar feed
            </Button>
          ))}
        </div>
    </SectionCard>
  );
}
