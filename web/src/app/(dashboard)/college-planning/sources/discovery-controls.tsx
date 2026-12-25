"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { requestCollegeDiscovery, updateDiscoverySettings } from "@/lib/actions/college-discovery";
import type { DiscoverySummary } from "@/lib/colleges/discovery/types";

// Both panels share a single read-only refresh. Never resubmit a paid request
// on mount, on focus, or when a status check fails.
export function RefreshDiscovery({ active }: { active: boolean }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  useEffect(() => {
    if (!active) return;
    let remaining = 12;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      if (--remaining === 0) window.clearInterval(timer);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [active, router]);

  return (
    <Button type="button" icon="refresh" variant="outline" size="sm" loading={refreshing}
      onClick={() => startRefresh(() => router.refresh())}>
      Refresh status
    </Button>
  );
}

type Result = Awaited<ReturnType<typeof requestCollegeDiscovery>>;
type Operation = "request" | "settings";

export function DiscoveryControls({ discovery, rankings }: { discovery: DiscoverySummary; rankings: boolean }) {
  const { campuses, dailyLimit, scheduleUtc, pending, recent } = discovery;
  const router = useRouter();
  const [busy, startAction] = useTransition();
  const [operation, setOperation] = useState<Operation>();
  const [result, setResult] = useState<Result>();
  const [college, setCollege] = useState("");
  const feed = rankings ? "rankings" : "general";
  const topic = rankings ? "ranking" : "source";
  const selected = campuses.find((campus) => String(campus.unitId) === college);
  const underway = pending.some((p) => p.college === selected?.name) ||
    recent.some((run) => run.status === "running" && run.college === selected?.name);

  function submit(action: Operation, request: () => Promise<Result>) {
    if (busy) return;
    setOperation(action);
    setResult(undefined);
    startAction(async () => {
      try {
        const outcome = await request();
        setResult(outcome.ok && action === "request" && selected
          ? { ok: true, message: `Search requested for ${selected.name}. Check the history below for results.` }
          : outcome);
        if (outcome.ok) {
          if (action === "request") setCollege("");
          router.refresh();
        }
      } catch {
        setResult({ ok: false, message: "Couldn’t confirm the change. Refresh status before trying again." });
      }
    });
  }

  const feedback = result && <Alert variant={result.ok ? "success" : "error"}>{result.message}</Alert>;
  return (
    <div className="inset space-y-3">
      <form aria-label={`Run ${topic} discovery`} className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        if (!selected || underway) return;
        submit("request", () => requestCollegeDiscovery({ feed, unitId: selected.unitId }));
      }}>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-[1_1_15rem]">
            <Select id={`${feed}-college`} label={`College for ${topic} search`}
              aria-describedby={`${feed}-allowance`} placeholder="Choose a college"
              required disabled={busy} value={college} onChange={(event) => {
                setCollege(event.target.value);
                if (operation === "request") setResult(undefined);
              }}
              options={campuses.map((c) => ({ value: String(c.unitId), label: c.name }))} />
          </div>
          <Button type="submit" icon="search" loading={busy && operation === "request"}
            disabled={busy || !selected || underway}>Run now</Button>
        </div>
        <p id={`${feed}-allowance`} className="meta">
          {underway ? "This college is already queued or running." :
            `All firms share three extra manual ${topic} searches per UTC day, one per college. These are separate from the scheduled limit and usually start within a minute.`}
        </p>
        {operation === "request" && feedback}
      </form>
      <details className="border-t border-gray-200 pt-2">
        <summary className="font-semibold text-primary-700">Discovery settings</summary>
        <form className="mt-2 space-y-2" aria-label={rankings ? "Ranking discovery settings" : "Source discovery settings"}
          onChange={() => { if (operation === "settings") setResult(undefined); }}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            submit("settings", () => updateDiscoverySettings({
              feed, dailyLimit: Number(data.get("dailyLimit")), scheduleUtc: String(data.get("scheduleUtc")),
            }));
          }}>
          <div className="flex flex-wrap items-end gap-3" key={`${dailyLimit}-${scheduleUtc}`}>
            <div className="min-w-0 flex-[0_1_8rem]">
              <Input id={`${feed}-limit`} label="Daily limit" name="dailyLimit" type="number"
                required min={0} max={10} step={1} defaultValue={dailyLimit} disabled={busy} />
            </div>
            <div className="min-w-0 flex-[0_1_11rem]">
              <Input id={`${feed}-time`} label="Start time (UTC)" name="scheduleUtc" type="time"
                required step={60} defaultValue={scheduleUtc} disabled={busy} />
            </div>
            <Button type="submit" variant="outline" disabled={busy} loading={busy && operation === "settings"}>
              Save settings
            </Button>
          </div>
          <p className="meta">
            This schedule applies to all firms. Choose 0–10 searches per day, including retries.
            Set 0 to pause scheduled searches. Manual searches and checks on existing sources will continue.
          </p>
          {operation === "settings" && feedback}
        </form>
      </details>
    </div>
  );
}
