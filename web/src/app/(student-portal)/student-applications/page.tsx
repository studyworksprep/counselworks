import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationCard } from "@/components/applications/application-card";
import { ApplicationsBoard } from "@/components/applications/applications-board";
import { SectionCard } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { StartApplicationButton } from "@/components/colleges/student-list-actions";
import { PageShell } from "@/components/layout/page-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { ApplicationsIcon } from "@/components/icons";
import { buildApplicationOverview } from "@/lib/applications/overview";
import { studentWorkspacePath } from "@/lib/colleges/workspace";
import { ESSAY_STATUS_PORTAL_LABELS } from "@/lib/constants/essays";
import { taskPath } from "@/lib/constants/task-links";
import { TASK_STATUS_LABELS } from "@/lib/constants/tasks";
import {
  getApplicationReadiness, getInterviewStudents, getStudentApplications, getStudentCollegeList,
} from "@/lib/db/queries";
import { formatCalendarDate, formatDate, humanizeToken } from "@/lib/utils";

type Props = { searchParams: Promise<{ view?: string | string[] }> };

const shortDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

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
  const { rows, summary } = overview;
  const waiting = (list?.plan ?? []).filter((row) => !row.application);

  return (
    <PageShell
      title="My Applications"
      description="Deadlines, requirements and next steps for every college you are applying to."
      icon="applications"
      actions={<LinkButton href="/student-colleges" icon="colleges" variant="outline">College List</LinkButton>}
    >
      <div className="space-y-6">
        <div className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard title="Applications" value={summary.total} icon="applications"
            subtitle={waiting.length ? `${waiting.length} more not started` : summary.total === 1 ? "college" : "colleges"} />
          <StatCard title="Submitted" value={`${summary.submitted} of ${summary.total}`} icon="send" tone="emerald"
            subtitle={summary.decided ? `${summary.decided} with a decision` : "Recorded by your counselor"} />
          <StatCard title="Next deadline" value={summary.next ? shortDay(summary.next.date) : "None"} icon="due"
            subtitle={summary.next ? `${summary.next.name}${summary.next.timing ? `, ${summary.next.timing}` : ""}` : "Nothing upcoming"} />
          <StatCard title="Needs attention" value={summary.attention} icon="warning" tone={summary.attention ? "rose" : "slate"}
            subtitle={summary.attention ? "Due soon, past due or to confirm" : "Nothing urgent"} />
        </div>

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

        {overview.generalEssays.length > 0 && (
          <SectionCard title="General essays" icon="essays" count={overview.generalEssays.length} headingId="general-essays">
            <p className="meta mb-3">Essays that are not linked to one college, such as your personal statement.</p>
            <ul className="row-list">
              {overview.generalEssays.map((essay) => (
                <li key={essay.id} className="list-row flex flex-wrap items-baseline justify-between gap-3">
                  <Link prefetch={false} className="link" href={`/student-essays/${essay.id}`}>{essay.title}</Link>
                  <span className="meta">{ESSAY_STATUS_PORTAL_LABELS[essay.status] ?? humanizeToken(essay.status)}</span>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}

        {overview.otherTasks.length > 0 && (
          <SectionCard title="Other application tasks" icon="tasks" count={overview.otherTasks.length} headingId="other-tasks">
            <ul className="row-list">
              {overview.otherTasks.map((task) => (
                <li key={task.id} className="list-row flex flex-wrap items-baseline justify-between gap-3">
                  <Link prefetch={false} className="link" href={taskPath(task.id, "student")}>{task.title}</Link>
                  <span className="meta">
                    {TASK_STATUS_LABELS[task.status] ?? humanizeToken(task.status)}
                    {task.due && ` · Due ${task.dueIsDay ? formatCalendarDate(task.due) : formatDate(task.due)}`}
                  </span>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
      </div>
    </PageShell>
  );
}
