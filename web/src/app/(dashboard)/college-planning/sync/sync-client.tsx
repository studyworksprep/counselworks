"use client";

import { CollegePlanningTabs } from "@/components/colleges/college-planning-tabs";
import { useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";

interface SyncStatus {
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface BatchResult {
  done: boolean;
  synced: number;
  failed: number;
  remaining: number;
  errors: { name: string; error: string }[];
}

type SyncError = { name: string; error: string };

const SYNC_MODES = [
  { mode: "unsynced", title: "New colleges only", detail: "Colleges that have never been synced.", action: "Sync new" },
  { mode: "stale", title: "New and out of date", detail: "Also refreshes data over 30 days old.", action: "Sync out of date" },
  { mode: "all", title: "Everything", detail: "Refreshes every college in the catalog.", action: "Sync all" },
] as const;

function duration(colleges: number) {
  const minutes = Math.ceil((colleges * 4) / 60);
  if (minutes < 90) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  return `${Math.round(minutes / 60)} hours`;
}

export function SyncClient({
  counts,
  lastSync,
}: {
  counts: { unsynced: number; total: number; stale: number };
  lastSync: SyncStatus | null;
}) {
  const router = useRouter();
  const [isSyncing, setIsSyncing] = useState(false);
  const [progress, setProgress] = useState<{
    synced: number;
    failed: number;
    remaining: number;
    errors: { name: string; error: string }[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const abortRef = useRef(false);

  const handleSync = useCallback(async (mode: "unsynced" | "stale" | "all") => {
    setError(null);
    setDoneMessage(null);
    setProgress(null);
    setIsSyncing(true);
    setStopping(false);
    abortRef.current = false;

    let totalSynced = 0;
    let totalFailed = 0;
    const allErrors: { name: string; error: string }[] = [];

    try {
      while (!abortRef.current) {
        const res = await fetch("/api/colleges/bulk-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error || `Request failed (${res.status})`);
          break;
        }

        const result: BatchResult = await res.json();
        totalSynced += result.synced;
        totalFailed += result.failed;
        allErrors.push(...result.errors);

        setProgress({
          synced: totalSynced,
          failed: totalFailed,
          remaining: result.remaining,
          errors: allErrors.slice(-20),
        });

        if (result.done) {
          setDoneMessage(
            `Sync complete. ${totalSynced} synced, ${totalFailed} failed.`
          );
          return;
        }
      }
      if (abortRef.current) {
        setDoneMessage(`Sync stopped. ${totalSynced} synced, ${totalFailed} failed.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error");
    } finally {
      setIsSyncing(false);
      router.refresh();
    }
  }, [router]);

  const handleStop = useCallback(() => {
    abortRef.current = true;
    setStopping(true);
  }, []);

  const syncedCount = counts.total - counts.unsynced;
  const syncPercent =
    counts.total > 0 ? Math.round((syncedCount / counts.total) * 100) : 0;

  const isRunning =
    lastSync?.action === "sync_progress" &&
    (lastSync.metadata.synced as number) + (lastSync.metadata.failed as number) <
      (lastSync.metadata.total as number);

  return (
    <PageShell
      title="College data sync"
      description="Admissions, cost and outcome figures from the federal College Scorecard"
      actions={
        <Button icon="refresh" variant="outline" onClick={() => router.refresh()}>
          Refresh Status
        </Button>
      }
    >
      <CollegePlanningTabs />
      {error && (
        <Alert className="mb-4">{error}</Alert>
      )}
      {doneMessage && (
        <Alert variant={doneMessage.startsWith("Sync complete") ? "success" : "info"} className="mb-4">{doneMessage}</Alert>
      )}

      {/* Live progress during sync */}
      {isSyncing && (
        <div className="callout callout-info mb-4" role="status">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">
                {stopping ? "Stopping after this batch..." : "Sync in progress. Keep this page open."}
              </p>
              <p className="mt-0.5 text-sm tabular-nums">
                {progress
                  ? `${progress.synced} synced · ${progress.failed} failed · ${progress.remaining} remaining`
                  : "Starting..."}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={handleStop} disabled={stopping}>
              Stop
            </Button>
          </div>
        </div>
      )}
      {!!progress?.errors.length && (
        <details className="callout callout-warning mb-4">
          <summary className="cursor-pointer font-semibold">Colleges that failed in this sync</summary>
          <ErrorList errors={progress.errors} />
        </details>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard title="Colleges" value={counts.total.toLocaleString()} icon="colleges" />
        <StatCard title="Synced" value={syncedCount.toLocaleString()} subtitle={`${syncPercent}% of the catalog`} tone="emerald" icon="approve" />
        <StatCard title="Never synced" value={counts.unsynced.toLocaleString()} tone={counts.unsynced ? "amber" : "slate"} icon="due" />
        <StatCard title="Out of date" value={counts.stale.toLocaleString()} subtitle="Over 30 days old" tone={counts.stale ? "amber" : "slate"} icon="refresh" />
      </div>

      <SectionCard title="Start a sync" icon="refresh" headingId="start-sync" className="mb-6">
        <p className="-mt-2 mb-4 text-sm text-gray-600">
          Each college takes about 4 seconds. Keep this page open while it runs.
        </p>
        <ul className="row-list">
          {SYNC_MODES.map(({ mode, title, detail, action }) => {
            const size = mode === "unsynced" ? counts.unsynced : mode === "stale" ? counts.stale + counts.unsynced : counts.total;
            return (
              <li key={mode} className="list-row">
                <div className="min-w-0 flex-1 basis-56">
                  <h3 className="font-semibold text-gray-900">{title}</h3>
                  <p className="meta">
                    {detail}{" "}
                    {size > 0
                      ? `${size.toLocaleString()} college${size === 1 ? "" : "s"}, about ${duration(size)}.`
                      : "Nothing to sync."}
                  </p>
                </div>
                <Button
                  icon="refresh"
                  size="sm"
                  variant={mode === "unsynced" ? "primary" : "outline"}
                  onClick={() => handleSync(mode)}
                  disabled={isSyncing || size === 0}
                >
                  {action}
                </Button>
              </li>
            );
          })}
        </ul>
      </SectionCard>

      <SectionCard
        title="Last sync"
        icon="due"
        headingId="last-sync"
        action={
          isRunning ? <StatusChip tone="active">In progress</StatusChip>
            : lastSync?.action === "sync_complete" ? <StatusChip tone="done">Complete</StatusChip>
            : undefined
        }
      >
        {!lastSync ? (
          <SectionEmpty>No sync has been run yet.</SectionEmpty>
        ) : (
          <>
            <dl className="detail-grid grid-cols-3 sm:grid-cols-3">
              {(["synced", "failed", "total"] as const).map((key) => (
                <div key={key}>
                  <dt className="capitalize">{key}</dt>
                  <dd className="tabular-nums">{String(lastSync.metadata[key] ?? 0)}</dd>
                </div>
              ))}
            </dl>
            <p className="meta mt-3">
              Last updated{" "}
              {new Date(lastSync.created_at).toLocaleString("en-US", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
            {Array.isArray(lastSync.metadata.errors) && lastSync.metadata.errors.length > 0 && (
              <details className="callout callout-warning mt-4">
                <summary className="cursor-pointer font-semibold">Recent errors</summary>
                <ErrorList errors={lastSync.metadata.errors as SyncError[]} />
              </details>
            )}
          </>
        )}
      </SectionCard>
    </PageShell>
  );
}

function ErrorList({ errors }: { errors: SyncError[] }) {
  return (
    <ul className="mt-2 space-y-1 text-sm [overflow-wrap:anywhere]">
      {errors.map((err, i) => (
        <li key={i}>{err.name}: {err.error}</li>
      ))}
    </ul>
  );
}
