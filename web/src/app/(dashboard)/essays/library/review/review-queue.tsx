"use client";
import { ArrowLink } from "@/components/ui/arrow-link";
import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { Alert } from "@/components/ui/alert";
import { StatusChip } from "@/components/ui/status-chip";
import { formatCalendarDate, humanizeToken } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { CollegePromptReviewRow, CollegePromptSetRow } from "@/lib/db/queries";
import { promptReviewDue } from "@/lib/colleges/prompt-review";
import { startCollegePromptReview } from "@/lib/actions/college-prompts";

function StartReview({ set, canEdit }: { set: CollegePromptSetRow; canEdit: boolean }) {
  const router = useRouter();
  const yearId = useId();
  const [year, setYear] = useState(set.entry_year);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return <div className="space-y-2">
    <div className="flex items-end gap-2">
      <div className="w-36"><Input id={yearId} label="Review entry year" type="number" min={2020} max={2200} value={year} onChange={e => setYear(Number(e.target.value))} disabled={!canEdit || pending} /></div>
      <Button icon="preview" variant="outline" className="whitespace-nowrap" disabled={!canEdit} loading={pending} onClick={() => start(async () => {
        setError(""); const result = await startCollegePromptReview(set.id, year);
        if (result.error) setError(result.error); else router.push(`/essays/library/review/${result.id}`);
      })}>Start review</Button>
    </div>
    {error && <Alert>{error}</Alert>}
  </div>;
}

export function PromptReviewQueue({ sets, reviews, canEdit, today, checks }: { checks: {scorecard_id:number; entry_year:number; changed_at:string; issue:string}[]; sets: CollegePromptSetRow[]; reviews: CollegePromptReviewRow[]; canEdit: boolean; today: string }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [year, setYear] = useState("all");
  const years = [...new Set([...sets, ...reviews].map(s => s.entry_year))].sort((a,b) => b-a);
  const matches = (s: CollegePromptSetRow) => s.college_name.toLowerCase().includes(search.toLowerCase()) && (year === "all" || String(s.entry_year) === year);
  const filtering = !!search || year !== "all";
  const sourceChecks = checks.flatMap((check) => {
    const source = sets.find((set) => set.scorecard_id === check.scorecard_id && set.entry_year === check.entry_year)
      ?? sets.find((set) => set.scorecard_id === check.scorecard_id);
    if (!source || !matches({ ...source, entry_year: check.entry_year })) return [];
    const release = reviews.find((r) => r.scorecard_id === check.scorecard_id && r.entry_year === check.entry_year && r.review_state === "published");
    return [{ check, source, reviewed: !!release?.published_at && release.published_at >= check.changed_at }];
  });
  const drafts = reviews.filter(s => s.review_state === "draft" && matches(s));
  const history = reviews.filter(s => s.review_state !== "draft" && matches(s));
  const published = sets.filter(s => matches(s) && (filter !== "due" || promptReviewDue(s, today)));
  return (
    <PageShell title="Annual prompt reviews" description="Check official requirements and publish updates for your firm">
      <ArrowLink back href="/essays/library" className="mb-5">Prompt library</ArrowLink>
      <div className="callout callout-info mb-5 space-y-2 text-sm">
        <p>
          Choose the college entry year before you start. Every review begins unverified, including a copy for next year.
          Staff prepare drafts, and owners and admins publish them.
        </p>
        <p>Publishing changes new assignments only. Students keep their existing writing, limits and sharing.</p>
      </div>
      <div className="surface mb-6 grid gap-3 px-5 py-3.5 sm:grid-cols-3 sm:px-6">
        <Input aria-label="Search prompt reviews" placeholder="Search colleges..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select
          aria-label="Review entry year filter"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          options={[{ value: "all", label: "All entry years" }, ...years.map((y) => ({ value: String(y), label: `Fall ${y}` }))]}
        />
        <Select
          aria-label="Review status filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          options={[{ value: "all", label: "All current requirements" }, { value: "due", label: "Due or awaiting verification" }]}
        />
      </div>
      <div className="space-y-6">
        {sourceChecks.length > 0 && (
          <SectionCard title="Official source checks" icon="catalog" headingId="retrieval-checks" count={sourceChecks.length}>
            <ul className="row-list">
              {sourceChecks.map(({ check, source, reviewed }) => (
                <li key={`${source.scorecard_id}-${check.entry_year}`} className="list-row">
                  <div className="min-w-0 flex-1 basis-60">
                    <h3 className="font-semibold text-gray-900">{source.college_name} · Fall {check.entry_year}</h3>
                    <p className="meta">
                      {check.issue || (reviewed ? "Source checked before the latest publication." : "Retrieved wording available for review.")}
                    </p>
                  </div>
                  <StartReview set={{ ...source, entry_year: check.entry_year }} canEdit={canEdit} />
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
        <SectionCard title="Draft reviews" icon="edit" headingId="draft-reviews" count={drafts.length}>
          {drafts.length === 0 ? (
            <SectionEmpty>No drafts{filtering ? " match" : " yet. Start one from the current requirements below"}.</SectionEmpty>
          ) : (
            <ul className="row-list">
              {drafts.map((s) => (
                <li key={s.id} className="list-row">
                  <div className="min-w-0 flex-1 basis-60">
                    <Link href={`/essays/library/review/${s.id}`} className="font-semibold text-gray-900 hover:text-primary-700 hover:underline">
                      {s.college_name} · Fall {s.entry_year} · Revision {s.revision}
                    </Link>
                    <p className="meta">
                      {s.college_library_prompts.length} response{s.college_library_prompts.length !== 1 && "s"} · Updated {formatCalendarDate(s.updated_at)}
                    </p>
                  </div>
                  <StatusChip tone="neutral">Draft</StatusChip>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Current requirements" icon="colleges" headingId="current-requirements" count={published.length}>
          {published.length === 0 ? (
            <SectionEmpty>No current requirements match.</SectionEmpty>
          ) : (
            <ul className="row-list">
              {published.map((s) => {
                const due = promptReviewDue(s, today);
                const next = s.review_due_on ?? (s.verified_on ? `${Number(s.verified_on.slice(0, 4)) + 1}${s.verified_on.slice(4)}` : null);
                return (
                  <li key={s.id} className="list-row">
                    <div className="min-w-0 flex-1 basis-60 space-y-1.5">
                      <h3 className="font-semibold text-gray-900">{s.college_name} · Fall {s.entry_year}</h3>
                      <p className="meta">
                        {s.firm_id ? `Your firm, revision ${s.revision}` : "Shared library"} · Last checked:{" "}
                        {s.verified_on ? formatCalendarDate(s.verified_on) : "not verified"} · Next check: {next ? formatCalendarDate(next) : "now"}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusChip tone={due ? "attention" : "done"}>
                          {due ? "Review due or awaiting verification" : "Source check current"}
                        </StatusChip>
                        <ArrowLink external href={s.source_url}>Official source</ArrowLink>
                      </div>
                    </div>
                    <StartReview set={s} canEdit={canEdit} />
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Publication history" icon="due" headingId="review-history">
          {history.length === 0 ? (
            <SectionEmpty>{filtering ? "No publications match." : "Your firm hasn't published a review yet."}</SectionEmpty>
          ) : (
            <ul className="row-list">
              {history.map((s) => (
                <li key={s.id} className="list-row">
                  <Link className="font-semibold text-gray-900 hover:text-primary-700 hover:underline min-w-0 flex-1 basis-60" href={`/essays/library/review/${s.id}`}>
                    {s.college_name} · Fall {s.entry_year} · Revision {s.revision}
                  </Link>
                  <span className="meta">
                    {humanizeToken(s.review_state)}
                    {s.published_at && ` · ${formatCalendarDate(s.published_at)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </PageShell>
  );
}
