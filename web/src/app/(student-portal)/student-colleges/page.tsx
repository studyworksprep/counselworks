import { CompareToggle } from "@/components/colleges/comparison-picker";
import { ArrowLink } from "@/components/ui/arrow-link";
import { balanceHref, profileHref } from "@/lib/colleges/research-links";
import { ADMIT_RATE_RANGES, displayCategory, listGuidance } from "@/lib/colleges/list-guidance";
import { PrivateCollegeNoteEditor } from "@/components/colleges/private-college-note";
import { CollegeCardResearch, CollegeListSummary } from "@/components/colleges/college-list-research";
import { summarizeCollegePlan } from "@/lib/colleges/plan";
import { AddCollegeButton } from "@/components/colleges/student-list-actions";
import { CollegeListBoard } from "@/components/colleges/college-list-board";
import type { CollegeListRow } from "@/lib/colleges/list-columns";
import Link from "next/link";
import { CollegeListTabs, CounselorRequests, SavedColleges, SavedPlanSummary } from "./college-research";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/link-button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { getStudentCollegeList, getStudentCollegeOutcomes } from "@/lib/db/queries";
import { CollegeOutcomeHistory } from "@/components/colleges/college-outcome-history";
import {
  CollegeBalance,
  CollegeCategoryHeading,
  PortalCollegeCard,
} from "@/components/colleges/portal-college-card";
import {
  INTERVIEW_STATUS_LABELS,
  ENGAGEMENT_TYPE_LABELS,
  parseEngagementLog,
} from "@/lib/constants/engagement";
import {
  COLLEGE_BALANCE_CATEGORIES,
  COLLEGE_LIST_STATUS_LABELS,
} from "@/lib/constants/colleges";
import { ROUND_SHORT_LABELS } from "@/lib/constants/applications";
import { formatDate, humanizeToken } from "@/lib/utils";

interface CollegeType {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state_region: string | null;
  acceptance_rate: number | null;
  sat_avg: number | null;
  act_avg: number | null;
  undergraduate_size: number | null;
  tuition_in_state: number | null;
  tuition_out_state: number | null;
  net_price_avg: number | null;
  graduation_rate: number | null;
  retention_rate: number | null;
  earnings_median_10yr: number | null;
  institution_type: string | null;
  locale_type: string | null;
  usnews_national_rank: number | null;
  usnews_liberal_arts_rank: number | null;
}

const statusBadgeVariant: Record<string, "default" | "primary" | "success"> = {
  researching: "default",
  applied: "primary",
  decision_received: "success",
};

const categoryOrder = COLLEGE_BALANCE_CATEGORIES.map((c) => c.value);

type Props = { searchParams: Promise<{ tab?: string | string[]; view?: string | string[] }> };
type CollegeList = NonNullable<Awaited<ReturnType<typeof getStudentCollegeList>>>;

export default async function StudentCollegesPage({ searchParams }: Props) {
  const { tab, view } = await searchParams;
  // The student's plan rows feed both layouts of "On my list" (the research
  // summary and each card's interest, questions and application link), so
  // read them unless another tab was asked for by name.
  // The Planning view moved to Applications; keep old links working.
  // The planning view became the list on My Applications.
  if (view === "plan") redirect("/student-applications");
  const data = await getStudentCollegeList(tab !== "saved" && tab !== "counselor");
  if (!data) redirect("/sign-in");

  const { listed, suggestions, saved, unlocked } = data;
  const listIds = new Map(listed.map((row) => [row.college_id as string, row.id as string]));
  // A save row can exist only to hold the student's order for a listed
  // college (migration 00079). If that college later leaves the list for
  // good, the empty row is not something the student saved to research.
  const researching = saved.filter((row) => !listIds.has(row.college_id) &&
    !(row.list_position != null && !row.note && row.private_interest == null && !row.open_questions));
  const active = listed.filter((row) => row.status !== "removed");
  const removed = listed.filter((row) => row.status === "removed");
  const counts = { saved: researching.length, counselor: suggestions.length, list: active.length };
  // Preserve existing links to an established list. A student just starting
  // out lands on their work in progress instead of an empty official list.
  const selected = tab === "saved" || tab === "counselor" || tab === "list" ? tab
    : active.length ? "list"
    : suggestions.some((s) => s.status === "pending") ? "counselor"
    : researching.length ? "saved" : suggestions.length ? "counselor" : removed.length ? "list" : "saved";

  return (
    <PageShell
      title="My College List"
      actions={
        <>
          <AddCollegeButton />
          <LinkButton href="/student-explore" icon="search" variant="outline">Explore colleges</LinkButton>
        </>
      }
    >
      <div className="space-y-5">
        <CollegeListTabs active={selected} counts={counts} />
        {selected === "saved" ? (
          <SavedColleges saved={researching} suggestions={suggestions} unlocked={unlocked} />
        ) : selected === "counselor" ? (
          <CounselorRequests suggestions={suggestions} listIds={listIds} unlocked={unlocked}
            savedIds={new Set(researching.map((s) => s.college_id))} />
        ) : (
          <OfficialList data={active} removed={removed} notes={saved} unlocked={unlocked}
            progress={data.plan} cards={view === "cards"} owner={data.ownerKey} />
        )}
      </div>
    </PageShell>
  );
}

async function OfficialList({ data, removed, notes, unlocked, progress, cards, owner }: {
  /** The card grid instead of the big-picture list. */
  cards: boolean;
  owner: string;
  /** The student's own plan row for each listed college (interest, questions, application link). */
  progress: CollegeList["plan"];
  data: CollegeList["listed"];
  removed: CollegeList["listed"];
  notes: CollegeList["saved"];
  unlocked: boolean;
}) {
  const progressById = new Map((progress ?? []).map((row) => [row.id, row]));
  const byCollege = new Map(notes.map((note) => [note.college_id, note]));
  // Anonymized firm history at each listed college (fix plan 13.2).
  const collegeIds = data.map((item) => item.college_id as string);
  const outcomes = await getStudentCollegeOutcomes(collegeIds);
  const selfMarker = Object.values(outcomes.self)[0];

  // Group colleges by category
  const grouped: Record<string, typeof data> = {};
  for (const item of data) {
    const cat = displayCategory(item.category);
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(item);
  }

  const sortedCategories = categoryOrder.filter((cat) => grouped[cat]?.length);

  const counts = Object.fromEntries(
    sortedCategories.map((cat) => [cat, grouped[cat].length])
  );
  const guidance = listGuidance(data);

  const collegeOf = (item: (typeof data)[number]) => {
    const college = (item as Record<string, unknown>).colleges as CollegeType | CollegeType[] | null;
    return college ? (Array.isArray(college) ? college[0] : college) : null;
  };
  const rankOf = (c: CollegeType) => c.usnews_national_rank
    ? `#${c.usnews_national_rank} National`
    : c.usnews_liberal_arts_rank ? `#${c.usnews_liberal_arts_rank} Liberal Arts` : null;
  // The same card serves the Cards layout and the list's side panel.
  const renderCard = (item: (typeof data)[number], category: string, headingLevel?: "h2") => {
    const c = collegeOf(item);
    if (!c) return null;
    const engagement = parseEngagementLog(item.engagement_log_json);
    return (
      <PortalCollegeCard
        key={item.id}
        headingLevel={headingLevel}
        href={`/student-applications/college/${item.id}`}
        name={c.name}
        category={category}
        subtitle={item.intended_major}
        stats={c}
        rank={rankOf(c)}
        badges={
          <>
            {item.round_type && (
              <Badge variant="outline">
                {ROUND_SHORT_LABELS[item.round_type] ??
                  item.round_type.toUpperCase()}
              </Badge>
            )}
            {item.status && (
              <Badge variant={statusBadgeVariant[item.status] ?? "default"}>
                {COLLEGE_LIST_STATUS_LABELS[item.status] ??
                  humanizeToken(item.status)}
              </Badge>
            )}
          </>
        }
      >
        {progressById.has(item.id) && <CollegeCardResearch row={progressById.get(item.id)!} />}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <ArrowLink prefetch={false} href={profileHref(c.id, "/student-colleges?tab=list")}>Research profile</ArrowLink>
          <CompareToggle collegeId={c.id} collegeName={c.name} />
        </div>
        <div className="mt-3 border-t border-gray-100 pt-2">
          <PrivateCollegeNoteEditor collegeId={c.id} collegeName={c.name} saved={byCollege.get(c.id)} />
        </div>
        {/* Engagement (fix plan 10.9): interview + visits */}
        {(item.interview_status || engagement.length > 0) && (
          <div className="mt-3 border-t border-gray-100 pt-2 text-xs text-gray-600">
            {item.interview_status && (
              <p>
                Interview:{" "}
                <span className="font-medium">
                  {INTERVIEW_STATUS_LABELS[item.interview_status] ??
                    item.interview_status}
                </span>
                {item.interview_at && ` · ${formatDate(item.interview_at)}`}
              </p>
            )}
            {engagement.slice(0, 3).map((entry, i) => (
              <p key={i} className="text-gray-600">
                {ENGAGEMENT_TYPE_LABELS[entry.type] ?? entry.type}
                {entry.date && ` · ${formatDate(entry.date)}`}
              </p>
            ))}
          </div>
        )}

        <CollegeOutcomeHistory
          collegeName={c.name}
          outcomes={outcomes?.byCollege[c.id]}
          self={selfMarker ? { label: "You", ...selfMarker } : null}
        />
      </PortalCollegeCard>
    );
  };
  // Counselor order, as read. The board applies the student's own order.
  const entries = data.map((item) => ({ item, category: displayCategory(item.category) }));
  const rows: CollegeListRow[] = entries.flatMap(({ item, category }) => {
    const c = collegeOf(item);
    if (!c) return [];
    const plan = progressById.get(item.id);
    return [{
      id: item.id, collegeId: c.id, name: c.name, category,
      round: item.round_type ? ROUND_SHORT_LABELS[item.round_type] ?? item.round_type.toUpperCase() : null,
      roundValue: item.round_type,
      status: COLLEGE_LIST_STATUS_LABELS[item.status] ?? humanizeToken(item.status),
      major: item.intended_major,
      location: [c.city, c.state_region].filter(Boolean).join(", ") || null,
      type: c.institution_type ? humanizeToken(c.institution_type) : null,
      setting: c.locale_type ? humanizeToken(c.locale_type) : null,
      undergrads: c.undergraduate_size, admitRate: c.acceptance_rate, sat: c.sat_avg, act: c.act_avg,
      netPrice: c.net_price_avg, tuitionIn: c.tuition_in_state, tuitionOut: c.tuition_out_state,
      gradRate: c.graduation_rate, retention: c.retention_rate, earnings: c.earnings_median_10yr,
      rank: c.usnews_national_rank ?? c.usnews_liberal_arts_rank, rankLabel: rankOf(c),
      interest: plan?.interest ?? null, questions: plan?.questions ?? "",
      application: plan?.application ? { href: plan.application.href, status: plan.application.status } : null,
      position: plan?.position ?? null,
    }];
  });

  return (
    <div className="space-y-6">
      {data.length === 0 ? (
        <EmptyState
          icon={<Icon name="colleges" />}
          title="No colleges on your list yet"
          description="Add a college to start your list, or explore and save schools to research first."
          actionLabel="Explore colleges"
          actionHref="/student-explore"
        />
      ) : (
        <div className="space-y-8">
          {progress && <CollegeListSummary summary={summarizeCollegePlan(progress)} />}
          <CollegeBalance counts={counts}>
            {guidance && (
              <div className="mt-3 space-y-2 border-t border-gray-100 pt-3 text-sm text-gray-700">
                <p className="max-w-prose text-pretty">{guidance.message}</p>
                {guidance.focus && (unlocked ? (
                  <ArrowLink className="text-balance" href={balanceHref(guidance.focus)} prefetch={false}>
                    Explore colleges with admit rates {ADMIT_RATE_RANGES[guidance.focus]}
                  </ArrowLink>
                ) : (
                  <ArrowLink href="/student-interview" icon="interview">Finish stage 1 for recommendations</ArrowLink>
                ))}
              </div>
            )}
          </CollegeBalance>
          <nav aria-label="College list layout" className="pill-tabs">
            <Link href="/student-colleges?tab=list" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
              aria-current={!cards ? "page" : undefined}><Icon name="viewTimeline" className="h-4 w-4" />List</Link>
            <Link href="/student-colleges?tab=list&view=cards" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
              aria-current={cards ? "page" : undefined}><Icon name="viewBoard" className="h-4 w-4" />Cards</Link>
          </nav>
          {!cards ? (
            <CollegeListBoard owner={owner} rows={rows}
              details={Object.fromEntries(entries.map(({ item, category }) => [item.id, renderCard(item, category, "h2")]))} />
          ) : sortedCategories.map((category) => (
            <section key={category}>
              <CollegeCategoryHeading category={category} count={grouped[category].length} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {grouped[category].map((item) => renderCard(item, category))}
              </div>
            </section>
          ))}
        </div>
      )}
      {removed.length > 0 && (
        <details className="surface p-4">
          <summary className="cursor-pointer text-sm font-semibold text-gray-700">Removed schools ({removed.length})</summary>
          <ul className="row-list mt-3">
            {removed.map((row) => {
              const college = Array.isArray(row.colleges) ? row.colleges[0] : row.colleges;
              return (
                <li key={row.id} className="list-row block">
                  <LinkButton variant="ghost" href={`/student-applications/college/${row.id}`}>{college?.name}</LinkButton>
                  <SavedPlanSummary entry={byCollege.get(row.college_id)} />
                  {byCollege.has(row.college_id) && (
                    <PrivateCollegeNoteEditor collegeId={row.college_id} collegeName={college?.name ?? "this college"} saved={byCollege.get(row.college_id)} />
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}
