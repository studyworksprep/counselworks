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
  COLLEGE_LIST_CATEGORIES,
  COLLEGE_LIST_STATUS_LABELS,
} from "@/lib/constants/colleges";
import { ROUND_SHORT_LABELS } from "@/lib/constants/applications";
import { formatDate, humanizeToken } from "@/lib/utils";

interface CollegeType {
  id: string;
  name: string;
  slug: string;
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

const categoryOrder: string[] = COLLEGE_LIST_CATEGORIES.map((c) => c.value);

export default async function StudentCollegesPage() {
  const data = await getStudentCollegeList();

  if (!data) {
    redirect("/sign-in");
  }

  // Anonymized firm history at each listed college (fix plan 13.2).
  const collegeIds = data
    .map((item) => {
      const c = (item as Record<string, unknown>).colleges as
        | { id: string }
        | { id: string }[]
        | null;
      return Array.isArray(c) ? c[0]?.id : c?.id;
    })
    .filter((id): id is string => Boolean(id));
  const outcomes = await getStudentCollegeOutcomes(collegeIds);
  const selfMarker = Object.values(outcomes.self)[0] ?? null;

  // Group colleges by category
  const grouped: Record<string, typeof data> = {};
  for (const item of data) {
    const cat = item.category ?? "target";
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(item);
  }

  const sortedCategories = categoryOrder.filter((cat) => grouped[cat]?.length);

  const counts = Object.fromEntries(
    sortedCategories.map((cat) => [cat, grouped[cat].length])
  );

  return (
    <PageShell
      title="My College List"
      description="Research and track your college options"
      actions={
        <LinkButton href="/student-explore" icon="search" variant="outline">
          Explore colleges
        </LinkButton>
      }
    >
      {data.length === 0 ? (
        <EmptyState
          icon={<Icon name="colleges" />}
          title="No colleges on your list yet"
          description="Your counselor will help you build your college list. You can also explore colleges and suggest ones you like."
          actionLabel="Explore colleges"
          actionHref="/student-explore"
        />
      ) : (
        <div className="space-y-8">
          <CollegeBalance counts={counts} />
          {sortedCategories.map((category) => {
            const items = grouped[category];
            return (
              <section key={category}>
                <CollegeCategoryHeading category={category} count={items.length} />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {items.map((item) => {
                    const college = (item as Record<string, unknown>)
                      .colleges as CollegeType | CollegeType[] | null;
                    const c = college
                      ? Array.isArray(college)
                        ? college[0]
                        : college
                      : null;

                    if (!c) return null;

                    const engagement = parseEngagementLog(item.engagement_log_json);

                    return (
                      <PortalCollegeCard
                        key={item.id}
                        href={`/student-colleges/${item.id}`}
                        name={c.name}
                        category={item.category ?? "target"}
                        subtitle={item.intended_major}
                        stats={c}
                        rank={
                          c.usnews_national_rank
                            ? `#${c.usnews_national_rank} National`
                            : c.usnews_liberal_arts_rank
                              ? `#${c.usnews_liberal_arts_rank} Liberal Arts`
                              : null
                        }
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
                          outcomes={outcomes.byCollege[c.id]}
                          self={selfMarker ? { label: "You", ...selfMarker } : null}
                        />
                      </PortalCollegeCard>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
