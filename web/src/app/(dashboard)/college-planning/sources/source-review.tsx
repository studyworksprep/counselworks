"use client";

import { useRef, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { StatusChip } from "@/components/ui/status-chip";
import { reviewCollegeSource } from "@/lib/actions/college-sources";
import { rankingProviders } from "@/lib/colleges/rankings/publishers";
import { categoryLabels } from "@/lib/colleges/official/types";
import type { StaffSource } from "./guide-comparison";

const conflicts = { label: "Ranking conflicts", matches: (row: StaffSource) => !!row.guide?.conflict };
const filters = [
  { label: "Needs review", matches: (row: StaffSource) => row.needsReview },
  { label: "Published", matches: (row: StaffSource) => row.published },
  { label: "Hidden", matches: (row: StaffSource) => row.decision === "hidden" },
  { label: "All sources", matches: () => true },
  conflicts,
] as const;
const pageSize = 10;

const dates = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

function SourceStatus({ row }: { row: StaffSource }) {
  if (row.status === "pending") return <StatusChip tone="neutral" icon="clock">Awaiting first check</StatusChip>;
  if (row.published) return <StatusChip tone="done">Published</StatusChip>;
  if (row.decision === "hidden" && !row.needsReview) return <StatusChip tone="muted">Hidden</StatusChip>;
  return <StatusChip tone="attention">{row.discovered ? "Needs counselor review" : "Needs review"}</StatusChip>;
}

type Decision = NonNullable<StaffSource["decision"]>;

function SourceItem({ row, onSuccess }: { row: StaffSource; onSuccess: (message: string) => void }) {
  const [pending, startTransition] = useTransition();
  const [choice, setChoice] = useState<Decision>();
  const [error, setError] = useState<string>();
  const publisher = row.ranking && rankingProviders[row.ranking.provider];
  const matched = row.status === "verified" || row.status === "review";
  const canDecide = row.revision && row.status !== "pending";

  function decide(decision: Decision) {
    const { id, revision, reviewId } = row;
    if (!revision) return;
    setError(undefined);
    setChoice(decision);
    startTransition(async () => {
      try {
        const result = await reviewCollegeSource({ id, revision, reviewId, decision });
        if ("error" in result) setError(result.error);
        else onSuccess(`${row.college} · ${row.title} ${decision === "approved" ? "approved" : "hidden"} for your firm.`);
      } catch {
        setError("Couldn’t confirm the decision. Refresh the page to check the latest status.");
      }
    });
  }

  return (
    <article
      data-source={row.id}
      aria-labelledby={`source-${row.id}`}
      aria-busy={pending}
      className="space-y-3 px-5 py-5 [overflow-wrap:anywhere] sm:px-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="eyebrow">{row.college} · {row.category === "ranking" ? "University ranking" : categoryLabels[row.category]}</p>
          <h2 id={`source-${row.id}`} className="section-title mt-1">{row.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {row.discovered && <StatusChip tone="neutral">AI candidate</StatusChip>}
          <SourceStatus row={row} />
        </div>
      </div>
      <p className="text-sm text-gray-800">{row.summary}</p>
      {publisher && (
        <div className="space-y-1 text-sm text-gray-700">
          {row.guide && (
            <p className={row.guide.conflict ? "callout callout-warning" : "font-medium text-ink-900"}>
              <strong>{row.guide.conflict ? "Ranking conflict." : "Rank matches the guide."}</strong>{" "}
              U.S. News Best Colleges {row.ranking?.edition} · {row.guide.title} · {row.guide.position}
              {row.guide.conflict && " · Check the campus, comparison group and result before sharing this link."}
            </p>
          )}
          <p>Approval shares the university link, publisher, edition and eligible topics. It leaves the published rankings unchanged.</p>
          <details>
            <summary className="cursor-pointer font-semibold">How {publisher.name} evaluates colleges</summary>
            <p className="mt-1">{publisher.method}</p>
            <ArrowLink external href={publisher.methodology}>Publisher methodology</ArrowLink>
          </details>
        </div>
      )}
      {row.matchingField && <p className="text-sm font-medium text-ink-900">{row.category === "major" ? "Matching field" : "Matching preference"} · {row.matchingField}</p>}
      {row.issue && !row.published && !row.guide?.conflict && <p className="callout callout-warning">{row.issue}</p>}
      {row.evidence && (
        <div className="inset">
          <p className="meta mb-1 font-semibold">{matched ? "Source passage" : "Passage to check"}</p>
          {row.evidence.split("\n").map((excerpt, i) => (
            <blockquote key={i} cite={row.url} className="text-sm text-gray-700">“{excerpt}”</blockquote>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <ArrowLink external href={row.url}>Official source</ArrowLink>
          {row.academicYear && <span className="meta">{row.academicYear}</span>}
          {row.checkedAt && <span className="meta">Checked {dates.format(new Date(row.checkedAt))}</span>}
          {row.reviewedAt && <span className="meta">Reviewed {dates.format(new Date(row.reviewedAt))}</span>}
        </div>
        {canDecide && (
          <div className="flex gap-2" role="group" aria-label={`Review ${row.title} at ${row.college}`}>
            {(row.decision !== "hidden" || row.needsReview) && (
              <Button size="sm" variant="outline" onClick={() => decide("hidden")}
                disabled={pending} loading={pending && choice === "hidden"}>Hide</Button>
            )}
            {matched && !row.published && (
              <Button size="sm" icon="approve" onClick={() => decide("approved")}
                disabled={pending} loading={pending && choice === "approved"}>{publisher ? "Approve link" : "Approve"}</Button>
            )}
          </div>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
    </article>
  );
}

export function SourceReview({ rows }: { rows: StaffSource[] }) {
  const [publisher, setPublisher] = useState("");
  const [campus, setCampus] = useState("");
  const [discoveredOnly, setDiscoveredOnly] = useState(false);
  const [filter, setFilter] = useState<(typeof filters)[number]>(() => rows.some((r) => r.needsReview) ? filters[0] : filters[3]);
  const [message, setMessage] = useState("");
  const [page, setPage] = useState(1);
  const results = useRef<HTMLDivElement>(null);
  const colleges = new Map(rows.map((row) => [String(row.unitId), row.college]));
  const hasConflicts = rows.some(conflicts.matches);
  const scoped = rows.filter((row) => (!campus || String(row.unitId) === campus) && (!discoveredOnly || row.discovered) &&
    (!publisher || (publisher === "all" ? !!row.ranking : row.ranking?.provider === publisher)));
  const visible = scoped.filter(filter.matches);
  const pageCount = Math.ceil(visible.length / pageSize);
  // An approval or hide can remove the last item on the current page.
  const currentPage = Math.min(page, Math.max(1, pageCount));
  const start = (currentPage - 1) * pageSize;

  function resetPage() {
    setPage(1);
    setMessage("");
  }

  function goToPage(next: number) {
    setPage(next);
    setMessage("");
    results.current?.focus({ preventScroll: true });
    results.current?.scrollIntoView({ block: "start" });
  }

  return (
    <Card>
      <div className="toolbar flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter sources" className="flex flex-wrap gap-1.5">
          {filters.map((option, index) => (option !== conflicts || hasConflicts || filter === option) && (
            <Button key={option.label} variant={filter === option ? "primary" : "secondary"}
              size="sm" aria-pressed={filter === option} aria-describedby={`count-${index}`}
              onClick={() => { setFilter(option); resetPage(); }}>
              {option.label}
              <span id={`count-${index}`} className="tabular-nums" aria-hidden="true">{scoped.filter(option.matches).length}</span>
            </Button>
          ))}
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
            <input type="checkbox" checked={discoveredOnly}
              onChange={(event) => { setDiscoveredOnly(event.target.checked); resetPage(); }} />
            AI candidates only
          </label>
          <Select
            aria-label="Ranking publisher"
            className="min-w-0 max-w-full sm:w-auto sm:max-w-xs"
            placeholder="All source types"
            options={[
              { value: "all", label: "All rankings" },
              ...Object.entries(rankingProviders).map(([value, provider]) => ({ value, label: provider.name })),
            ]}
            value={publisher}
            onChange={(event) => { setPublisher(event.target.value); resetPage(); }}
          />
          <Select
            aria-label="Campus"
            className="min-w-0 max-w-full sm:w-auto sm:max-w-xs"
            placeholder="All campuses"
            options={Array.from(colleges, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))}
            value={campus}
            onChange={(event) => { setCampus(event.target.value); resetPage(); }}
          />
        </div>
      </div>
      <details className="border-b border-gray-200 px-5 py-3 text-sm text-gray-700 sm:px-6">
        <summary className="cursor-pointer font-semibold">How source checks work</summary>
        <p className="mt-2 max-w-prose">
          CounselWorks checks official university pages in the background. Verified facts from curated sources can appear automatically.
          AI candidates always require counselor review. Check the campus, dates and wording on the official page before approving.
        </p>
        <p className="mt-2 max-w-prose">
          Each ranking is reviewed separately. If several approved topics use one announcement, the link stays visible
          until all its topics are withdrawn.
        </p>
        <p className="mt-2 max-w-prose">
          Hide a fact to keep it out of your firm’s results until someone approves it.
          A changed, unavailable or expired source needs a new successful check before you can approve it.
        </p>
      </details>
      {message && <Alert className="mx-5 mt-4 sm:mx-6" variant="success">{message}</Alert>}
      <div ref={results} tabIndex={-1} role="region" aria-label={`Sources, page ${currentPage}`}
        className="scroll-mt-24 divide-y divide-gray-200">
        {visible.slice(start, start + pageSize).map((row) => <SourceItem key={row.id} row={row} onSuccess={setMessage} />)}
      </div>
      {pageCount > 1 && (
        <nav aria-label="Source pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-5 py-3 text-sm sm:px-6">
          <span className="tabular-nums" aria-live="polite">
            {start + 1}–{Math.min(start + pageSize, visible.length)} of {visible.length} sources
          </span>
          <div className="flex items-center gap-2">
            <button className="pager-button" disabled={currentPage === 1} onClick={() => goToPage(currentPage - 1)}>Previous</button>
            <span className="tabular-nums">{currentPage} / {pageCount}</span>
            <button className="pager-button" disabled={currentPage === pageCount} onClick={() => goToPage(currentPage + 1)}>Next</button>
          </div>
        </nav>
      )}
      {!visible.length && (
        <EmptyState
          title={filter === filters[0] ? "No sources need review" : "No matching sources"}
          description={rows.length ? "View all sources or adjust your filters." : "College sources will appear here as they are added."}
          actionLabel={rows.length ? "View all sources" : undefined}
          onAction={() => { setFilter(filters[3]); setCampus(""); setPublisher(""); setDiscoveredOnly(false); resetPage(); }}
        />
      )}
    </Card>
  );
}
