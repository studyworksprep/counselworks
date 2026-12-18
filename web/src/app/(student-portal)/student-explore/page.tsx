import { SaveCollegeButton } from "@/components/colleges/private-college-note";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { FeatureBanner } from "@/components/cards/feature-banner";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";
import Link from "next/link";
import { CompareToggle } from "@/components/colleges/comparison-picker";
import { StudentSearchForm } from "./search-form";
import { filterParams, matchedField, parseFilters } from "@/lib/colleges/student-filters";
import { balanceHref, parseBalanceFocus, profileHref, resultsHref, similarHref } from "@/lib/colleges/research-links";
import { ADMIT_RATE_RANGES } from "@/lib/colleges/list-guidance";
import { getStudentExplore, type ExploreCollege, type StudentCollegeSuggestion } from "@/lib/db/queries";
import {
  COLLEGE_SUGGESTION_STATUS_LABELS,
  COLLEGE_SUGGESTION_STATUS_TONES,
} from "@/lib/constants/colleges";
import { formatDate, humanizeToken } from "@/lib/utils";
import { SuggestCollegeButton, WithdrawSuggestionButton } from "./explore-actions";

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pct(v: number | null) {
  return v == null ? null : `${v.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 2 })} admitted`;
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
  entry,
  saved,
  canSuggest,
  from,
  field,
}: {
  from: string;
  field: string | null;
  college: ExploreCollege;
  suggestion?: StudentCollegeSuggestion;
  entry?: { id: string; removed: boolean };
  saved: boolean;
  canSuggest: boolean;
}) {
  const matches = college.fitComparisons.filter((c) => c.status === "match").map((c) => c.reason);
  const fits = [...matches.slice(0, 2), ...college.factors, ...matches.slice(2)].slice(0, 3);
  const misses = college.fitComparisons.filter((c) => c.status === "mismatch" && !college.excludedReasons.includes(c.reason)).slice(0, 2);
  const checks = college.fitComparisons.filter((c) => c.importance !== "requirement" && c.status === "verify").slice(0, 2);
  const facts = [
    size(college.undergraduate_size),
    college.locale_type ? humanizeToken(college.locale_type) : null,
    college.institution_type ? humanizeToken(college.institution_type) : null,
    pct(college.acceptance_rate),
    usd(college.net_price_avg),
  ].filter(Boolean);
  const answered = suggestion && suggestion.status !== "withdrawn" && suggestion.status !== "declined";
  return (
    <article className="tile-box flex min-w-0 flex-col gap-3 p-4 [overflow-wrap:anywhere]" data-college={college.id}>
      <div>
        <h3 className="subsection-title">
          <Link prefetch={false} href={profileHref(college.id, from)} className="text-primary-700 underline decoration-primary-200 underline-offset-4 hover:decoration-current">
            {college.name}
          </Link>
        </h3>
        <p className="meta">{[college.city, college.state_region].filter(Boolean).join(", ") || "Location not listed"}</p>
        {college.namedByStudent && (
          <StatusChip tone="active" className="mt-2">
            You named this college
          </StatusChip>
        )}
      </div>
      {field && <p className="inset text-sm"><strong>Reported field</strong> · {field}</p>}
      {facts.length > 0 && <p className="text-sm text-gray-700">{facts.join(" · ")}</p>}
      {college.excludedReasons.length > 0 && (
        <div className="inset text-sm">
          <StatusChip tone="problem">Outside your requirements</StatusChip>
          <ul className="mt-1 space-y-1 text-gray-700">
            {college.excludedReasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      {college.unverifiedRequirements.length > 0 && (
        <div className="inset text-sm">
          <StatusChip tone="attention">Requirements to check</StatusChip>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-gray-700">
            {college.unverifiedRequirements.map((reason, i) => <li key={i}>{reason}</li>)}
          </ul>
        </div>
      )}
      {fits.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Why it’s worth a look</p>
          <ul className="mt-1 space-y-1 text-gray-700">
            {fits.map((reason, i) => <li key={i}>{reason}</li>)}
          </ul>
        </div>
      )}
      {misses.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Other differences</p>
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
        <CompareToggle collegeId={college.id} collegeName={college.name} />
        <ArrowLink href={similarHref(college.id, from)} prefetch={false}
          aria-label={`Similar colleges for ${college.name}`}>Similar colleges</ArrowLink>
        {college.website_url?.startsWith("https://") && (
          <ArrowLink external href={college.website_url} aria-label={`Visit ${college.name} website (opens in a new tab)`}>College website</ArrowLink>
        )}
        {!entry && <SaveCollegeButton collegeId={college.id} saved={saved} />}
        {entry ? (
          <ArrowLink href={`/student-colleges/${entry.id}`}>
            {entry.removed ? "Removed from your list" : "On your list"}
          </ArrowLink>
        ) : answered ? (
          <StatusChip tone={COLLEGE_SUGGESTION_STATUS_TONES[suggestion.status]}>
            Suggested · {COLLEGE_SUGGESTION_STATUS_LABELS[suggestion.status]}
          </StatusChip>
        ) : canSuggest ? (
          <SuggestCollegeButton collegeId={college.id} collegeName={college.name} />
        ) : null}
      </div>
    </article>
  );
}

export default async function StudentExplorePage({ searchParams }: Props) {
  const params = await searchParams;
  const { q, page } = params;
  const filters = parseFilters(params);
  const filtered = Object.keys(filterParams(filters)).length > 0;
  // An empty query can disappear during navigation. A page number also
  // distinguishes browsing the full catalog from the recommendations view.
  const term = Array.isArray(q) ? q[0] : q;
  const search = term ?? (page === undefined && !filtered ? undefined : "");
  const focus = search === undefined ? parseBalanceFocus(params.balance) : undefined;
  const data = await getStudentExplore(search, Number(Array.isArray(page) ? page[0] : page), filters, focus);
  if (!data) redirect("/sign-in");

  const byCollege = new Map(data.suggestions.map((s) => [s.college_id, s]));
  const saved = new Set(data.savedCollegeIds);
  const visibleSuggestions = data.suggestions.filter((s) => s.status !== "withdrawn");
  const pageLink = (n: number) => resultsHref(data.search, n, filters);
  const from = data.browsing ? pageLink(data.page) : focus ? balanceHref(focus) : "/student-explore";
  const cards = (colleges: ExploreCollege[]) => (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {colleges.map((college) => (
        <CollegeCard
          key={college.id}
          college={college}
          from={from}
          field={matchedField(college, filters)}
          suggestion={byCollege.get(college.id)}
          entry={data.listedByCollege[college.id]}
          saved={saved.has(college.id)}
          canSuggest={data.unlocked}
        />
      ))}
    </div>
  );

  return (
    <PageShell
      title="Explore colleges"
      description={data.unlocked
        ? "Save schools privately or send a suggestion to your counselor."
        : "Save schools privately while you work on your interview."}
      icon="colleges"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <LinkButton href="/student-colleges?tab=saved" variant="outline">Saved</LinkButton>
          <LinkButton href="/student-colleges" icon="colleges" variant="outline">My college list</LinkButton>
        </div>
      }
    >
      <div className="space-y-6">
        {!data.unlocked ? (
          <FeatureBanner
            icon="interview"
            title="Finish stage 1 for recommendations"
            description={`You’ve answered ${data.answeredCount} of ${data.totalCount} questions. Finish stage 1 to see how schools fit your preferences and send suggestions to your counselor. You can skip questions and change your answers later.`}
            href="/student-interview"
            action="Continue stage 1"
          />
        ) : !data.hasListAnswers && (
          <FeatureBanner
            icon="interview"
            title="Update your stage 1 answers to see matches"
            description="Answer current college-list questions to personalize your results."
            href="/student-interview"
            action="Update stage 1"
          />
        )}

        <SectionCard title="Search all colleges" icon="search" tone="violet" headingId="search-colleges"
          action={data.browsing && <ArrowLink back href="/student-explore" prefetch={false}>
            {data.hasListAnswers ? "Back to recommendations" : "Clear search"}
          </ArrowLink>}
        >
          <StudentSearchForm search={data.search} browsing={data.browsing} filters={filters} />
          {data.browsing && (
            <div className="mt-4 space-y-4">
              {data.total ? (
                <>
                  <p className="meta">
                    Showing {data.offset + 1}–{data.offset + data.results.length} of {data.total.toLocaleString("en-US")} {data.total === 1 ? "college" : "colleges"}
                    {data.search && <> for “{data.search}”</>}
                  </p>
                  {cards(data.results)}
                  {data.pages > 1 && (
                    <nav aria-label="College search pages" className="flex flex-wrap items-center justify-center gap-4">
                      {data.page > 1 && <LinkButton size="sm" variant="outline" prefetch={false} href={pageLink(data.page - 1)}>Previous</LinkButton>}
                      <span className="meta">Page {data.page} of {data.pages}</span>
                      {data.page < data.pages && <LinkButton size="sm" variant="outline" prefetch={false} href={pageLink(data.page + 1)}>Next</LinkButton>}
                    </nav>
                  )}
                </>
              ) : (
                <SectionEmpty>{filtered ? "No colleges match all of these filters. Try a broader field or remove a filter. Schools with missing data can drop out of filtered results." : "No colleges found. Try a different spelling or ask your counselor about a missing school."}</SectionEmpty>
              )}
            </div>
          )}
        </SectionCard>

        {data.hasListAnswers && focus && (
          <SectionCard title={`Colleges with admit rates ${ADMIT_RATE_RANGES[focus]}`} icon="colleges"
            headingId="list-recommendations"
            action={<ArrowLink href="/student-explore" prefetch={false}>All recommendations</ArrowLink>}
          >
            <p className="mb-4 max-w-prose text-sm text-gray-700">
              These overall rates can differ by program and don’t predict your chances.
              Each college matches a stage 1 preference or has awarded degrees related to a field you chose.
              Check current majors and discuss where a school fits with your counselor.
            </p>
            {data.suggested.length || data.toVerify.length ? cards([...data.suggested, ...data.toVerify]) : (
              <SectionEmpty>We couldn’t confirm a new match in this range. Review your preferences or ask your counselor for ideas.</SectionEmpty>
            )}
            <ArrowLink className="mt-4" href="/student-interview" icon="interview">Review preferences</ArrowLink>
          </SectionCard>
        )}

        {data.hasListAnswers && !data.browsing && !focus && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <details className="max-w-2xl text-sm text-gray-700">
                <summary className="cursor-pointer font-semibold text-ink-900">How we choose these colleges</summary>
                <p className="mt-2">
                  We start with your interview and give extra weight to your top priorities.
                  We leave out schools already on your list, those you ruled out and known deal-breaker conflicts.
                  We flag requirements that still need checking.
                </p>
                <p className="mt-2">
                  Your profile, past degrees and graduation rates can help order the results.
                  We count your closest SAT or ACT match once. Rankings count only if reputation is a top priority.
                  Open a college to see how it fits, or choose Similar colleges to explore alternatives.
                </p>
              </details>
              <ArrowLink href="/student-interview" icon="interview">Update preferences</ArrowLink>
            </div>
            {data.suggested.length > 0 && (
              <SectionCard title="Suggested for you" icon="colleges" count={data.suggested.length} headingId="suggested-for-you">
                {cards(data.suggested)}
              </SectionCard>
            )}
            {data.toVerify.length > 0 && (
              <SectionCard title="Schools to verify" icon="search" tone="violet" count={data.toVerify.length} headingId="schools-to-verify">
                <p className="meta mb-4">
                  These schools have at least one requirement we can’t confirm. Check the college website or ask your counselor before counting on a match.
                </p>
                {cards(data.toVerify)}
              </SectionCard>
            )}
            {!data.suggested.length && !data.toVerify.length && (
              <SectionEmpty>No additional schools to suggest right now. Browse the catalog to see how other schools compare with your preferences.</SectionEmpty>
            )}
          </>
        )}

        {data.unlocked && (
          <SectionCard title="My suggestions" icon="send" tone="violet" count={visibleSuggestions.length} headingId="my-suggestions"
            action={<ArrowLink href="/student-colleges?tab=counselor">With my counselor</ArrowLink>}
          >
            {visibleSuggestions.length ? (
              <ul className="row-list">
                {visibleSuggestions.map((s) => (
                  <li key={s.id} className="list-row flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink-900"><Link prefetch={false} className="hover:underline" href={profileHref(s.college_id, from)}>{data.collegeNames[s.college_id] ?? "A college"}</Link></p>
                      <p className="meta">Suggested {formatDate(s.submitted_at)}{s.decided_at ? ` · Answered ${formatDate(s.decided_at)}` : ""}</p>
                      {s.note && <p className="mt-1 text-sm text-gray-700">Your note: {s.note}</p>}
                      {s.decision_note && <p className="mt-1 text-sm text-gray-700">Your counselor: {s.decision_note}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusChip tone={COLLEGE_SUGGESTION_STATUS_TONES[s.status]}>{COLLEGE_SUGGESTION_STATUS_LABELS[s.status]}</StatusChip>
                      {s.status === "pending" && <WithdrawSuggestionButton id={s.id} submittedAt={s.submitted_at} />}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <SectionEmpty>Colleges you suggest appear here with your counselor’s answer.</SectionEmpty>
            )}
          </SectionCard>
        )}
      </div>
    </PageShell>
  );
}
