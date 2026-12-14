import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { FeatureBanner } from "@/components/cards/feature-banner";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import { LinkButton } from "@/components/ui/link-button";
import { Button } from "@/components/ui/button";
import { getStudentExplore, type ExploreCollege, type StudentCollegeSuggestion } from "@/lib/db/queries";
import {
  COLLEGE_SUGGESTION_STATUS_LABELS,
  COLLEGE_SUGGESTION_STATUS_TONES,
} from "@/lib/constants/colleges";
import { formatDate, humanizeToken } from "@/lib/utils";
import { SuggestCollegeButton, WithdrawSuggestionButton } from "./explore-actions";

interface Props {
  searchParams: Promise<{ q?: string }>;
}

function pct(v: number | null) {
  return v == null ? null : `${Math.round(v * 100)}% admitted`;
}

function usd(v: number | null) {
  return v == null ? null : `$${Math.round(v).toLocaleString("en-US")} average net price`;
}

function size(v: number | null) {
  return v == null ? null : `${v.toLocaleString("en-US")} undergraduates`;
}

/** One college, with why it fits from the student's own stage 1 answers. */
function CollegeCard({
  college,
  suggestion,
  onList,
  showExclusions,
}: {
  college: ExploreCollege;
  suggestion?: StudentCollegeSuggestion;
  onList: boolean;
  showExclusions: boolean;
}) {
  const fits = college.fitComparisons.filter((c) => c.status === "match").slice(0, 3);
  const misses = college.fitComparisons.filter((c) => c.status === "mismatch" && !college.excludedReasons.includes(c.reason)).slice(0, 2);
  const checks = college.fitComparisons.filter((c) => c.status === "verify").slice(0, 2);
  const facts = [
    size(college.undergraduate_size),
    college.locale_type ? humanizeToken(college.locale_type) : null,
    college.institution_type ? humanizeToken(college.institution_type) : null,
    pct(college.acceptance_rate),
    usd(college.net_price_avg),
  ].filter(Boolean);
  const answered = suggestion && suggestion.status !== "withdrawn" && suggestion.status !== "declined";
  return (
    <article className="tile-box flex flex-col gap-3 p-4" data-college={college.id}>
      <div>
        <h3 className="subsection-title">{college.name}</h3>
        <p className="meta">{[college.city, college.state_region].filter(Boolean).join(", ") || "Location not listed"}</p>
        {college.namedByStudent && (
          <StatusChip tone="active" className="mt-2">
            You named this college
          </StatusChip>
        )}
      </div>
      {facts.length > 0 && <p className="text-sm text-gray-700">{facts.join(" · ")}</p>}
      {showExclusions && college.excludedReasons.length > 0 && (
        <div className="inset text-sm">
          <p className="eyebrow">Misses a deal-breaker</p>
          <ul className="mt-1 space-y-1 text-gray-700">
            {college.excludedReasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      {fits.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Why it fits</p>
          <ul className="mt-1 space-y-1 text-gray-700">
            {fits.map((c) => (
              <li key={c.questionKey}>{c.reason}</li>
            ))}
          </ul>
        </div>
      )}
      {misses.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Not a perfect match</p>
          <ul className="mt-1 space-y-1 text-gray-700">
            {misses.map((c) => (
              <li key={c.questionKey}>{c.reason}</li>
            ))}
          </ul>
        </div>
      )}
      {checks.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Worth checking</p>
          <ul className="mt-1 space-y-1 text-gray-700">
            {checks.map((c) => (
              <li key={c.questionKey}>{c.reason}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {onList ? (
          <StatusChip tone="done">On your list</StatusChip>
        ) : answered ? (
          <StatusChip tone={COLLEGE_SUGGESTION_STATUS_TONES[suggestion.status]}>
            Suggested · {COLLEGE_SUGGESTION_STATUS_LABELS[suggestion.status]}
          </StatusChip>
        ) : (
          <SuggestCollegeButton collegeId={college.id} collegeName={college.name} />
        )}
      </div>
    </article>
  );
}

export default async function StudentExplorePage({ searchParams }: Props) {
  const { q } = await searchParams;
  const data = await getStudentExplore(q ?? "");
  if (!data) redirect("/sign-in");

  if (!data.unlocked) {
    return (
      <PageShell title="Explore colleges" description="Colleges matched to your interview answers" icon="colleges">
        <div className="space-y-6">
          <FeatureBanner
            icon="interview"
            title="Finish stage 1 of your interview to unlock this page"
            description={`You have answered ${data.answeredCount} of ${data.totalCount} college-list questions. When you finish stage 1, you will see colleges matched to your answers, search the whole catalog and suggest schools for your list.`}
            href="/student-interview"
            action="Continue stage 1"
          />
          <p className="inset text-sm text-gray-700">
            Stage 1 is about what you want from college: academics, place, campus life and cost. Every question is optional, and you can change any answer later.
          </p>
        </div>
      </PageShell>
    );
  }

  const byCollege = new Map(data.suggestions.map((s) => [s.college_id, s]));
  const listed = new Set(data.listedCollegeIds);
  const visibleSuggestions = data.suggestions.filter((s) => s.status !== "withdrawn");

  return (
    <PageShell
      title="Explore colleges"
      description="Colleges matched to your stage 1 answers. Suggest any of them for your list, and your counselor decides with you."
      icon="colleges"
      actions={
        <LinkButton href="/student-colleges" variant="outline" icon="colleges">
          My college list
        </LinkButton>
      }
    >
      <div className="space-y-6">
        {!data.hasListAnswers && (
          <FeatureBanner
            icon="interview"
            title="Update your stage 1 answers to see matches"
            description="Your college-list answers are from an earlier version of the interview, so there is nothing to match yet. Search the catalog below in the meantime."
            href="/student-interview"
            action="Update stage 1"
          />
        )}

        {data.hasListAnswers && (
          <SectionCard title="Suggested for you" icon="colleges" count={data.suggested.length} headingId="suggested-for-you">
            <p className="meta mb-4">
              Ranked by your stage 1 answers. Colleges that miss one of your deal-breakers, or are already on your list, are left out. Change an answer in your interview and this list updates.
            </p>
            {data.suggested.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.suggested.map((c) => (
                  <CollegeCard key={c.id} college={c} suggestion={byCollege.get(c.id)} onList={listed.has(c.id)} showExclusions={false} />
                ))}
              </div>
            ) : (
              <SectionEmpty>No catalog college matches every deal-breaker yet. Try loosening one in your interview, or search below.</SectionEmpty>
            )}
          </SectionCard>
        )}

        <SectionCard title="Search all colleges" icon="search" tone="violet" headingId="search-colleges">
          <form method="get" action="/student-explore#search-colleges" className="mb-4 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 basis-60">
              <label htmlFor="explore-search" className="field-label">
                College name
              </label>
              <input id="explore-search" name="q" defaultValue={data.search} minLength={2} className="field" placeholder="For example, Tufts" />
            </div>
            <Button type="submit" icon="search">
              Search
            </Button>
          </form>
          {data.search.length >= 2 ? (
            data.results.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.results.map((c) => (
                  <CollegeCard key={c.id} college={c} suggestion={byCollege.get(c.id)} onList={listed.has(c.id)} showExclusions />
                ))}
              </div>
            ) : (
              <SectionEmpty>No college in the catalog matches “{data.search}”. Ask your counselor if a school is missing.</SectionEmpty>
            )
          ) : (
            <SectionEmpty>Search by name to see how any college compares with your answers.</SectionEmpty>
          )}
        </SectionCard>

        <SectionCard title="My suggestions" icon="send" tone="violet" count={visibleSuggestions.length} headingId="my-suggestions">
          {visibleSuggestions.length ? (
            <ul className="row-list">
              {visibleSuggestions.map((s) => (
                <li key={s.id} className="list-row flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink-900">{data.collegeNames[s.college_id] ?? "A college"}</p>
                    <p className="meta">Suggested {formatDate(s.created_at)}{s.decided_at ? ` · Answered ${formatDate(s.decided_at)}` : ""}</p>
                    {s.note && <p className="mt-1 text-sm text-gray-700">Your note: {s.note}</p>}
                    {s.decision_note && <p className="mt-1 text-sm text-gray-700">Your counselor: {s.decision_note}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusChip tone={COLLEGE_SUGGESTION_STATUS_TONES[s.status]}>{COLLEGE_SUGGESTION_STATUS_LABELS[s.status]}</StatusChip>
                    {s.status === "pending" && <WithdrawSuggestionButton id={s.id} />}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <SectionEmpty>Colleges you suggest appear here with your counselor’s answer.</SectionEmpty>
          )}
        </SectionCard>
      </div>
    </PageShell>
  );
}
