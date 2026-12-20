import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationCard } from "@/components/applications/application-card";
import { ApplicationsBoard } from "@/components/applications/applications-board";
import { SectionCard } from "@/components/cards/section-card";
import { ApplicationExtras, ApplicationStats } from "@/components/applications/applications-summary";
import { StartApplicationButton } from "@/components/colleges/student-list-actions";
import { PageShell } from "@/components/layout/page-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { ApplicationsIcon } from "@/components/icons";
import { buildApplicationOverview } from "@/lib/applications/overview";
import { studentWorkspacePath } from "@/lib/colleges/workspace";
import {
  getApplicationReadiness, getInterviewStudents, getStudentApplications, getStudentCollegeList,
} from "@/lib/db/queries";

type Props = { searchParams: Promise<{ view?: string | string[] }> };

/**
 * My Applications: every application in one place. The list (default) shows
 * deadline, stage, checklist and writing progress per college and opens each
 * row to the detail Application readiness used to hold; cards are the same
 * applications one per tile. Colleges on the list with no application yet
 * sit below, ready to start.
 */
export default async function StudentApplicationsPage({ searchParams }: Props) {
  const { view } = await searchParams;
  // The planning view was replaced by the list.
  if (view === "plan") redirect("/student-applications");
  const cards = view === "cards";
  const [students, applications, list] = await Promise.all([
    getInterviewStudents(), getStudentApplications(), getStudentCollegeList(true),
  ]);
  const readiness = students[0] ? await getApplicationReadiness(students[0].id) : null;
  if (!readiness || readiness.surface !== "student") redirect("/sign-in");

  const overview = buildApplicationOverview(readiness, applications);
  const { rows } = overview;
  const waiting = (list?.plan ?? []).filter((row) => !row.application);

  return (
    <PageShell
      title="My Applications"
      description="Deadlines, requirements and next steps for every college you are applying to."
      icon="applications"
      actions={<LinkButton href="/student-colleges" icon="colleges" variant="outline">College List</LinkButton>}
    >
      <div className="space-y-6">
        <ApplicationStats overview={overview} notStarted={waiting.length} />

        {rows.length === 0 ? (
          <div className="surface max-w-3xl">
            <EmptyState
              icon={<ApplicationsIcon className="h-5 w-5" />}
              title="No applications yet"
              description={waiting.length
                ? "Start an application for a college on your list below."
                : "Add colleges to your list, then start an application for each one here."}
              actionLabel="View your college list"
              actionHref="/student-colleges"
            />
          </div>
        ) : (
          <>
            <nav aria-label="Applications layout" className="pill-tabs">
              <Link href="/student-applications" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
                aria-current={!cards ? "page" : undefined}><Icon name="viewTimeline" className="h-4 w-4" />List</Link>
              <Link href="/student-applications?view=cards" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
                aria-current={cards ? "page" : undefined}><Icon name="viewBoard" className="h-4 w-4" />Cards</Link>
            </nav>
            {cards ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {applications.map((app) => (
                  <ApplicationCard key={app.id} app={app} surface="student" today={readiness.today} />
                ))}
              </div>
            ) : <ApplicationsBoard rows={rows} />}
          </>
        )}

        {waiting.length > 0 && (
          <SectionCard title="On your list, not started" icon="colleges" count={waiting.length} headingId="not-started"
            action={<LinkButton size="sm" variant="ghost" href="/student-colleges" trailingIcon="next">College List</LinkButton>}>
            <ul className="row-list">
              {waiting.map((row) => (
                <li key={row.id} className="list-row flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link prefetch={false} href={studentWorkspacePath(row.id)} className="font-medium text-ink-900 hover:underline">{row.name}</Link>
                    <p className="meta">{row.category} · {row.status}{row.round && ` · ${row.round}`}</p>
                  </div>
                  <StartApplicationButton studentCollegeId={row.id} collegeName={row.name} round={row.roundValue} />
                </li>
              ))}
            </ul>
          </SectionCard>
        )}

        <ApplicationExtras overview={overview} />
      </div>
    </PageShell>
  );
}
