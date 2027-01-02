import Link from "next/link";
import { StatCard } from "@/components/cards/stat-card";
import { CollegeListBoard } from "@/components/colleges/college-list-board";
import { CollegeOutcomeHistory } from "@/components/colleges/college-outcome-history";
import { CollegeBalance, CollegeCategoryHeading, PortalCollegeCard } from "@/components/colleges/portal-college-card";
import { PageShell } from "@/components/layout/page-shell";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { summarizeFamilyList, type FamilyCollegeSource, type FamilyListEntry, type FamilyListSummary } from "@/lib/colleges/family-list";
import type { getParentCollegeOutcomes } from "@/lib/db/queries";

type Outcomes = Awaited<ReturnType<typeof getParentCollegeOutcomes>>;

export interface FamilyCollegeList {
  student: { id: string; first_name: string; last_name: string; graduation_year: number | null };
  items: FamilyCollegeSource[];
  entries: FamilyListEntry[];
}

/** $18,400 as "$18k": a range has to fit a summary card on a phone. */
const thousands = (value: number) => `$${Math.round(value / 1000)}k`;

function ListSummary({ summary }: { summary: FamilyListSummary }) {
  const { total, applying, netPrice } = summary;
  const range = netPrice && [...new Set([thousands(netPrice.low), thousands(netPrice.high)])].join("–");
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard title="On the list" value={total} icon="colleges" subtitle={total === 1 ? "college" : "colleges"} />
        <StatCard title="Applying" value={applying} icon="applications" tone="indigo"
          subtitle="Track in Applications" href="/family-applications" />
        <StatCard title="Avg. net price" value={range ?? "—"} icon="billing" className="col-span-2 lg:col-span-1"
          subtitle={!netPrice ? "Not reported yet"
            : netPrice.known < total ? `Per year, at ${netPrice.known} of ${total} colleges`
            : "Per year, lowest to highest"} />
      </div>
      <CollegeBalance counts={summary.counts} />
    </>
  );
}

/**
 * College Lists for a family: one list per child, laid out like the
 * student's own My College List but read-only.
 */
export function FamilyCollegesView({ lists, outcomes, cards }: {
  lists: FamilyCollegeList[];
  outcomes: Outcomes;
  cards: boolean;
}) {
  const several = lists.length > 1;

  const renderCard = ({ student }: FamilyCollegeList, { row, college }: FamilyListEntry, headingLevel: "h2" | "h4") => (
    <PortalCollegeCard
      key={row.id}
      headingLevel={headingLevel}
      href={`/family-applications/college/${row.id}`}
      name={row.name}
      category={row.category}
      subtitle={row.major}
      stats={college}
      rank={row.rank?.label}
      badges={
        <>
          {row.round && <Badge variant="outline">{row.round}</Badge>}
          <Badge variant="default">{row.status}</Badge>
        </>
      }
    >
      <CollegeOutcomeHistory
        collegeName={row.name}
        outcomes={outcomes.byCollege[row.collegeId]}
        self={outcomes.self[student.id] ? { label: student.first_name, ...outcomes.self[student.id] } : null}
      />
    </PortalCollegeCard>
  );

  return (
    <PageShell
      title="College Lists"
      description="The colleges on each student’s list, with cost and admission facts."
      actions={<LinkButton href="/family-applications" icon="applications" variant="outline">Applications</LinkButton>}
    >
      {lists.every((list) => list.entries.length === 0) ? (
        <EmptyState
          icon={<Icon name="colleges" />}
          title="No colleges on any student's list yet"
          description="College lists will appear here as your students build them with their counselor."
        />
      ) : (
        <div className="space-y-8">
          <nav aria-label="College list layout" className="pill-tabs">
            <Link href="/family-colleges" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
              aria-current={!cards ? "page" : undefined}><Icon name="viewTimeline" className="h-4 w-4" />List</Link>
            <Link href="/family-colleges?view=cards" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
              aria-current={cards ? "page" : undefined}><Icon name="viewBoard" className="h-4 w-4" />Cards</Link>
          </nav>
          {lists.map((list) => {
            const { student, entries } = list;
            const summary = summarizeFamilyList(list.items, entries.map(({ row }) => row));
            const name = `${student.first_name} ${student.last_name}`;
            return (
              <section key={student.id} id={`student-${student.id}`} aria-labelledby={`list-${student.id}`} className="scroll-mt-24 space-y-5">
                <div className="flex items-center gap-3">
                  <Avatar firstName={student.first_name} lastName={student.last_name} />
                  <div className="min-w-0">
                    <h2 id={`list-${student.id}`} className="section-title">{name}</h2>
                    {student.graduation_year && <p className="meta">Class of {student.graduation_year}</p>}
                  </div>
                </div>
                {entries.length === 0 ? (
                  <p className="inset text-sm text-gray-700">No colleges are on {student.first_name}’s list yet.</p>
                ) : (
                  <>
                    <ListSummary summary={summary} />
                    {cards ? (
                      Object.keys(summary.counts).map((category) => {
                        const group = entries.filter(({ row }) => row.category === category);
                        return (
                          <div key={category}>
                            <CollegeCategoryHeading as="h3" category={category} count={group.length} />
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                              {group.map((entry) => renderCard(list, entry, "h4"))}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <CollegeListBoard
                        readOnly
                        owner={`family:${student.id}`}
                        label={several ? `${name} college list` : "College list"}
                        hrefBase="/family-applications/college"
                        rows={entries.map(({ row }) => row)}
                        details={Object.fromEntries(entries.map((entry) => [entry.row.id, renderCard(list, entry, "h2")]))}
                      />
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
