import Link from "next/link";
import { redirect } from "next/navigation";
import { NetCostComparison } from "@/components/aid/net-cost-comparison";
import { ApplicationCard } from "@/components/applications/application-card";
import { ApplicationsBoard } from "@/components/applications/applications-board";
import { ApplicationExtras, ApplicationStats } from "@/components/applications/applications-summary";
import { PageShell } from "@/components/layout/page-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { ApplicationsIcon } from "@/components/icons";
import { buildApplicationOverview } from "@/lib/applications/overview";
import {
  getApplicationReadiness, getInterviewStudents, getParentAidComparison, getParentApplications,
} from "@/lib/db/queries";

type Props = { searchParams: Promise<{ view?: string | string[] }> };

/**
 * Applications for a family: one list per linked student, with the
 * deadline, stage, checklist and shared writing for each college. A row
 * opens to what Application readiness used to show on its own page. This
 * is a partial view by design: only essays and tasks shared with the
 * family are loaded (getApplicationReadiness filters by audience), and a
 * parent reads the checklist but does not change it.
 */
export default async function FamilyApplicationsPage({ searchParams }: Props) {
  const cards = (await searchParams).view === "cards";
  const [applications, aidByStudent, students] = await Promise.all([
    getParentApplications(), getParentAidComparison(), getInterviewStudents(),
  ]);
  if (!applications) redirect("/sign-in");

  const sections = (await Promise.all(students.map(async (student) => {
    const readiness = await getApplicationReadiness(student.id);
    if (!readiness || readiness.surface !== "family") return null;
    const own = applications.filter((app) => app.student_id === student.id);
    return { student, own, overview: buildApplicationOverview(readiness, own) };
  }))).filter((section) => section !== null);
  const several = sections.length > 1;

  return (
    <PageShell
      title="Applications"
      description="Deadlines, progress and next steps for each college your student is applying to."
      icon="applications"
      actions={<LinkButton href="/family-colleges" icon="colleges" variant="outline">College Lists</LinkButton>}
    >
      {applications.length === 0 ? (
        <div className="surface max-w-3xl">
          <EmptyState
            icon={<ApplicationsIcon className="h-5 w-5" />}
            title="No applications yet"
            description="Applications appear here once your student or counselor starts one from the college list."
            actionLabel="View college lists"
            actionHref="/family-colleges"
          />
        </div>
      ) : (
        <div className="space-y-8">
          <nav aria-label="Applications layout" className="pill-tabs">
            <Link href="/family-applications" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
              aria-current={!cards ? "page" : undefined}><Icon name="viewTimeline" className="h-4 w-4" />List</Link>
            <Link href="/family-applications?view=cards" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
              aria-current={cards ? "page" : undefined}><Icon name="viewBoard" className="h-4 w-4" />Cards</Link>
          </nav>
          {sections.map(({ student, own, overview }) => {
            const name = `${student.first_name} ${student.last_name}`;
            const aid = aidByStudent.find((group) => group.student_name === name);
            return (
              <section key={student.id} id={`student-${student.id}`} aria-label={`${name} applications`} className="scroll-mt-24 space-y-5">
                {several && <h2 className="section-title">{name}</h2>}
                <ApplicationStats overview={overview} />
                {!own.length ? (
                  <p className="inset text-sm text-gray-700">No applications have been started for {student.first_name} yet.</p>
                ) : cards ? (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {own.map((app) => <ApplicationCard key={app.id} app={app} surface="family" />)}
                  </div>
                ) : (
                  <ApplicationsBoard rows={overview.rows} surface="family"
                    label={several ? `${name} applications list` : "Applications list"} />
                )}
                <ApplicationExtras overview={overview} idPrefix={`${student.id}-`} />
                {aid && aid.rows.some((row) => row.awards.length > 0 || row.cost_of_attendance != null) && (
                  <NetCostComparison rows={aid.rows}
                    title={several ? `Net Cost Comparison — ${name}` : "Net Cost Comparison"} />
                )}
              </section>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
