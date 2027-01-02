import { SaveCollegeButton } from "@/components/colleges/private-college-note";
import { PageShell } from "@/components/layout/page-shell";
import { FeatureBanner } from "@/components/cards/feature-banner";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { StatusChip } from "@/components/ui/status-chip";
import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";
import { CdsCredit } from "@/components/colleges/cds-credit";
import { Icon } from "@/components/ui/icon";
import { TONE_PANEL } from "@/components/ui/area-tones";
import Link from "next/link";
import { CompareToggle } from "@/components/colleges/comparison-picker";
import { AddToMyListButton } from "@/components/colleges/student-list-actions";
import { CardFit, WrittenDealbreakers } from "./card-fit";
import { StudentSearchForm } from "./search-form";
import { discoveryRank, rankingOptions } from "@/lib/colleges/rankings/discovery";
import { requirementStatus, usesRanking } from "@/lib/colleges/explore-search";
import { cdsFor, sectionShares } from "@/lib/colleges/cds";
import { fieldMatch } from "@/lib/colleges/field-match";
import { filterParams, type StudentFilters } from "@/lib/colleges/student-filters";
import { balanceHref, profileHref, resultsHref, similarHref } from "@/lib/colleges/research-links";
import { ADMIT_RATE_RANGES, type BalanceFocus } from "@/lib/colleges/list-guidance";
import type { getStudentExplore, ExploreCollege, StudentCollegeSuggestion } from "@/lib/db/queries";
import {
  COLLEGE_SUGGESTION_STATUS_LABELS,
  COLLEGE_SUGGESTION_STATUS_TONES,
} from "@/lib/constants/colleges";
import { cn, formatDate } from "@/lib/utils";
import { SuggestCollegeButton, WithdrawSuggestionButton } from "./explore-actions";

export type ExploreData = NonNullable<Awaited<ReturnType<typeof getStudentExplore>>>;

/**
 * One college in Explore. Reads top to bottom the way a student decides:
 * what it is, the facts at a glance, why it fits their stage 1 answers,
 * then what they can do with it. A student may add it to their own list
 * directly (migration 00080) or ask their counselor about it first.
 */
function CollegeCard({
  college,
  suggestion,
  entry,
  saved,
  canSuggest,
  from,
  filters,
  confirmed,
}: {
  from: string;
  filters: StudentFilters;
  confirmed: boolean;
  college: ExploreCollege;
  suggestion?: StudentCollegeSuggestion;
  entry?: { id: string; removed: boolean };
  saved: boolean;
  canSuggest: boolean;
}) {
  const field = fieldMatch(college, filters.field);
  const rank = usesRanking(filters) ? discoveryRank(college.scorecard_id, filters.group) : null;
  const cds = cdsFor(college.scorecard_id);
  const evidence = [
    filters.small != null && cds?.classes && `${sectionShares(cds.classes.counts).small} of sections under 20`,
    filters.need != null && cds?.aid?.needMet != null && `${cds.aid.needMet}% of first-year need met on average`,
    filters.merit && "Merit awards reported",
    (filters.earnings != null || filters.order === "earnings") && college.earnings_median_10yr != null
      && `$${college.earnings_median_10yr.toLocaleString("en-US")} median earnings after 10 years`,
    filters.grad != null && college.graduation_rate != null && `${(college.graduation_rate * 100).toFixed(1)}% graduation rate`,
  ].filter(Boolean);
  const location = [college.city, college.state_region].filter(Boolean).join(", ");
  const answered = suggestion && suggestion.status !== "withdrawn" && suggestion.status !== "declined";
  const waiting = suggestion?.status === "pending";
  return (
    <article className="tile-box flex min-w-0 flex-col gap-3 p-4 transition-shadow hover:shadow-lift [overflow-wrap:anywhere]" data-college={college.id}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="subsection-title">
            <Link prefetch={false} href={profileHref(college.id, from)} className="text-primary-700 underline decoration-primary-200 underline-offset-4 hover:decoration-current">
              {college.name}
            </Link>
          </h3>
          {location && <p className="meta mt-0.5">{location}</p>}
        </div>
        <CompareToggle collegeId={college.id} collegeName={college.name} />
      </div>
      {college.namedByStudent && (
        <StatusChip tone="active" className="self-start">
          You named this college
        </StatusChip>
      )}
      {confirmed && <StatusChip tone="done" className="self-start">Stage 1 requirements confirmed</StatusChip>}
      {rank && <p className="text-sm font-medium text-ink-800">U.S. News {rank.label}</p>}
      {evidence.length > 0 && <p className="text-sm text-gray-700">{evidence.join(" · ")}</p>}
      <CardFit college={college} field={field?.title ?? null} related={field?.exact === false} />
      <div className="mt-auto space-y-2.5 border-t border-gray-100 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {entry ? (
            <LinkButton size="sm" variant="secondary" icon={entry.removed ? undefined : "check"} href={`/student-applications/college/${entry.id}`}>
              {entry.removed ? "Removed from your list" : "On your list"}
            </LinkButton>
          ) : (
            <>
              {!waiting && <AddToMyListButton collegeId={college.id} collegeName={college.name} />}
              <SaveCollegeButton collegeId={college.id} saved={saved} variant="outline" />
              {answered ? (
                <StatusChip tone={COLLEGE_SUGGESTION_STATUS_TONES[suggestion.status]}>
                  Suggested · {COLLEGE_SUGGESTION_STATUS_LABELS[suggestion.status]}
                </StatusChip>
              ) : canSuggest ? (
                <SuggestCollegeButton collegeId={college.id} collegeName={college.name} />
              ) : null}
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <ArrowLink href={similarHref(college.id, from)} prefetch={false}
            aria-label={`Similar colleges for ${college.name}`}>Similar colleges</ArrowLink>
          {college.website_url?.startsWith("https://") && (
            <ArrowLink external href={college.website_url} aria-label={`Visit ${college.name} website (opens in a new tab)`}>College website</ArrowLink>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * The Explore colleges page body, given its data. Separate from the route so
 * the layout can be rendered with sample data.
 */
export function ExploreView({ data, filters, focus }: { data: ExploreData; filters: StudentFilters; focus?: BalanceFocus }) {
  const filtered = Object.keys(filterParams(filters)).length > 0;
  const groups = rankingOptions();
  const unavailable = usesRanking(filters) && !Object.hasOwn(groups, filters.group ?? "overall");

  const inactiveRequirement = filters.requirements && !data.requirementKeys.length &&
    !(filters.requirements === "conflict" && data.hasRuledOut);

  const byCollege = new Map(data.suggestions.map((s) => [s.college_id, s]));
  const saved = new Set(data.savedCollegeIds);
  const visibleSuggestions = data.suggestions.filter((s) => s.status !== "withdrawn");
  const pageLink = (n: number) => resultsHref(data.search, n, filters);
  const listed: Record<string, { id: string; removed: boolean }> = data.listedByCollege;
  const listedCount = Object.values(listed).filter((entry) => !entry.removed).length;
  // A save row can also hold only the student's order for a listed college.
  const savedCount = data.savedCollegeIds.filter((id) => !data.listedByCollege[id]).length;
  const waitingCount = data.suggestions.filter((s) => s.status === "pending").length;
  const from = data.browsing ? pageLink(data.page) : focus ? balanceHref(focus) : "/student-explore";
  const cards = (colleges: ExploreCollege[]) => (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {colleges.map((college) => (
        <CollegeCard
          key={college.id}
          college={college}
          from={from}
          filters={filters}
          confirmed={data.browsing && requirementStatus(college, data.requirementKeys) === "met"}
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
      icon="search"
    >
      <div className="space-y-6">
        {/* Where what the student finds here ends up. Each card opens that
            tab of My College List, so Explore reads as the way in to it. */}
        <nav aria-label="My college research" className="grid auto-rows-fr grid-cols-3 gap-3">
          <StatCard title="Saved" value={savedCount} subtitle="Private to you" icon="check" tone="teal"
            href="/student-colleges?tab=saved" />
          <StatCard title="Sent" value={waitingCount} subtitle="Waiting on counselor" icon="send" tone="amber"
            href="/student-colleges?tab=counselor" />
          <StatCard title="On my list" value={listedCount} subtitle={listedCount === 1 ? "college" : "colleges"} icon="colleges"
            href="/student-colleges" />
        </nav>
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

        {data.hasWrittenDealbreakers && <WrittenDealbreakers />}

        <SectionCard title="Search all colleges" icon="search" tone="violet" headingId="search-colleges"
          className={cn("border-t-[3px]", TONE_PANEL.violet)}
          action={data.browsing && <ArrowLink back href="/student-explore" prefetch={false}>
            {data.hasListAnswers ? "Back to recommendations" : "Clear search"}
          </ArrowLink>}
        >
          <StudentSearchForm search={data.search} browsing={data.browsing} filters={filters}
            personalized={data.hasListAnswers} requirements={data.requirementKeys.length > 0} ruledOut={data.hasRuledOut} groups={groups} />
          {unavailable && <p className="meta mt-3">This U.S. News list is unavailable. Clear filters to start a new search.</p>}
          {inactiveRequirement && <p className="meta mt-3">You have no active stage 1 requirements for this filter. Clear filters to browse all matches.</p>}
          {filters.order === "fit" && !data.hasListAnswers && <p className="meta mt-3">Complete stage 1 to sort by best fit.</p>}
          {filters.order === "fit" && data.hasListAnswers && (
            <p className="meta mt-3">Best fit uses your stage 1 answers and priorities. Conflicts and schools you ruled out appear last.
              Open questions carry no penalty. Rankings don’t affect fit.</p>
          )}
          {(filters.small != null || filters.merit || filters.need != null) && <p className="meta mt-2"><CdsCredit /></p>}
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
              Each college matches a stage 1 preference or has records related to a field you chose.
              Discuss where each school fits with your counselor.
            </p>
            {data.suggested.length ? cards(data.suggested) : (
              <SectionEmpty>We couldn’t confirm a new match in this range. Review your preferences or ask your counselor for ideas.</SectionEmpty>
            )}
            <ArrowLink className="mt-4" href="/student-interview" icon="interview">Review preferences</ArrowLink>
          </SectionCard>
        )}

        {data.hasListAnswers && !data.browsing && !focus && (
          <>
            <div className="inset flex flex-wrap items-start justify-between gap-3">
              <details className="max-w-2xl text-sm text-gray-700">
                <summary className="flex cursor-pointer items-center gap-2 font-semibold text-ink-900">
                  <Icon name="ai" className="h-4 w-4 text-primary-700" />How we choose these colleges
                </summary>
                <p className="mt-2">
                  We leave out schools already on your list, those you ruled out and known deal-breaker conflicts.
                  Colleges you named appear first. Your top priorities give extra weight to the matches and differences we can verify.
                  Missing details never lower a score. Expand the requirement count on a card to see what still needs checking.
                </p>
                <p className="mt-2">
                  We compare your fields with reported bachelor’s programs. Past degrees can suggest related fields.
                  We use reported class sizes and aid history when they relate to your answers.
                  Your saved profile preferences can fill gaps in your interview. We count your closest SAT or ACT match once.
                  Rankings are for research only. Open a college for full details and sources.
                </p>
                <p className="meta mt-2"><CdsCredit /></p>
              </details>
              <ArrowLink href="/student-interview" icon="interview">Update preferences</ArrowLink>
            </div>
            {data.suggested.length ? (
              <SectionCard title="Suggested for you" icon="colleges" count={data.suggested.length} headingId="suggested-for-you">
                {cards(data.suggested)}
              </SectionCard>
            ) : (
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
