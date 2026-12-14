import { TONE_BAR } from "@/components/ui/area-tones";
import Link from "next/link";
import { ArrowLink } from "@/components/ui/arrow-link";
import { TASK_STATUS_LABELS, taskOwnerRoleLabel } from "@/lib/constants/tasks";
import { taskPath } from "@/lib/constants/task-links";
import { PageShell } from "@/components/layout/page-shell";
import { StatCard } from "@/components/cards/stat-card";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { FeatureBanner } from "@/components/cards/feature-banner";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import type {
  getStudentPortalData,
  getPortalNotesForStudent,
  getStudentEssays,
} from "@/lib/db/queries";
import { StudentEssaysSummary } from "@/components/essays/student-essays-summary";
import { cn, formatCalendarDate, formatDate, formatDateTime, humanizeToken, isOverdue } from "@/lib/utils";
import { StatusChip } from "@/components/ui/status-chip";
import { ROUND_FULL_LABELS, STAGE_LABELS, STAGE_TONES } from "@/lib/constants/applications";

export interface StudentDashboardViewProps {
  data: NonNullable<Awaited<ReturnType<typeof getStudentPortalData>>>;
  notes: Awaited<ReturnType<typeof getPortalNotesForStudent>>;
  essays: Awaited<ReturnType<typeof getStudentEssays>>;
  /** Interview stage 1 finished (unlocks Explore colleges); null when unknown. */
  listStageFinished?: boolean | null;
}

const PRIORITY_DOT: Record<string, string> = {
  high: "bg-danger-500",
  medium: "bg-warning-500",
};

/**
 * The student dashboard, drawn from already-loaded data (page.tsx reads
 * it). Presentation only, so it can be rendered with sample data for design
 * review.
 */
export function StudentDashboardView({ data, notes, essays, listStageFinished }: StudentDashboardViewProps) {
  const { student, tasks, overdueTasks, applications, upcomingMeetings } = data;

  return (
    <PageShell
      title={`Welcome, ${student.first_name}`}
      description={`${student.school_name ? student.school_name + " · " : ""}Class of ${student.graduation_year}`}
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          title="My open work"
          icon="tasks"
          tone={overdueTasks > 0 ? "rose" : undefined}
          href="/student-tasks"
          value={data.totalTasks}
          subtitle={
            overdueTasks > 0 ? `${overdueTasks} overdue` : "You're on track"
          }
        />
        <StatCard
          title="Applications"
          icon="applications"
          href="/student-applications"
          value={data.activeApplicationCount}
          subtitle="In progress"
        />
        <StatCard
          title="Total Schools"
          icon="colleges"
          href="/student-colleges"
          value={data.totalSchools}
          subtitle="On your list"
        />
        <StatCard
          title="Upcoming Meetings"
          icon="calendar"
          value={data.totalMeetings}
          subtitle={
            upcomingMeetings[0]
              ? formatDate(upcomingMeetings[0].scheduled_start_at)
              : "None scheduled"
          }
        />
      </div>

      {listStageFinished === false ? (
        <FeatureBanner
          className="mt-6"
          icon="interview"
          title="Finish stage 1 to unlock college suggestions"
          description="Stage 1 of your interview builds your college list. Finish it to see colleges matched to your answers and suggest schools to your counselor."
          href="/student-interview"
          action="Continue stage 1"
        />
      ) : (
        <FeatureBanner
          className="mt-6"
          icon="interview"
          title="Your interview and story bank"
          description="Explore your priorities, keep meaningful experiences, and answer your counselor's follow-up questions."
          href="/student-interview"
          action="Open interview"
        />
      )}
      {listStageFinished && (
        <FeatureBanner
          className="mt-4"
          icon="search"
          title="Colleges matched to your answers"
          description="See colleges that fit your stage 1 answers, search the catalog, and suggest schools for your list."
          href="/student-explore"
          action="Explore colleges"
        />
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <SectionCard
            title={`My work (showing ${tasks.length} of ${data.totalTasks})`}
            icon="tasks"
            action={<ArrowLink href="/student-tasks">All tasks</ArrowLink>}
          >
            {tasks.length === 0 ? (
              <SectionEmpty>
                No open work assigned to you. <Link className="link" href="/student-messages">Ask your counselor about next steps</Link>.
              </SectionEmpty>
            ) : (
              <ul className="space-y-2">
                {tasks.map((task) => {
                  const overdue = task.due_at && isOverdue(task.due_at);
                  return (
                    <li key={task.id}>
                      <Link
                        href={taskPath(task.id, "student")} className="group row-link"
                      >
                        <span
                          aria-hidden="true"
                          className={cn("h-2.5 w-2.5 shrink-0 rounded-full", PRIORITY_DOT[task.priority] ?? "bg-gray-300")}
                        />
                        <span className="min-w-0 flex-1 basis-40 text-sm font-semibold text-gray-900">
                          {task.title}
                        </span>
                        {overdue && <Badge variant="danger">Overdue</Badge>}
                        {task.due_at && (
                          <span className="text-xs text-gray-600">
                            {formatDate(task.due_on || task.due_at)}
                          </span>
                        )}
                        <Icon
                          name="next"
                          className="row-arrow"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>

          <StudentEssaysSummary essays={essays} />

          <SectionCard
            title="My Applications"
            icon="applications"
            action={<ArrowLink href="/student-applications">All applications</ArrowLink>}
          >
            {applications.length === 0 ? (
              <SectionEmpty>
                No applications yet. Your counselor will help you build your list.
              </SectionEmpty>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                      <th className="pb-2 font-semibold">School</th>
                      <th className="pb-2 font-semibold">Type</th>
                      <th className="pb-2 font-semibold">Status</th>
                      <th className="pb-2 font-semibold">Deadline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 border-t border-gray-200">
                    {applications.map((app) => (
                      <tr key={app.id}>
                        <td className="py-2.5 pr-3 font-semibold text-gray-900">
                          <Link prefetch={false} href={`/student-colleges/${app.student_college_id}`} className="hover:text-primary-700 hover:underline">{(() => {
                            const c = app.college as
                              | { name: string }
                              | { name: string }[]
                              | null;
                            if (!c) return "Unknown";
                            if (Array.isArray(c)) return c[0]?.name ?? "Unknown";
                            return c.name;
                          })()}</Link>
                        </td>
                        <td className="py-2.5 pr-3 text-gray-600">
                          {ROUND_FULL_LABELS[app.application_type] ??
                            humanizeToken(app.application_type)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusChip tone={STAGE_TONES[app.stage] ?? "neutral"}>
                            {STAGE_LABELS[app.stage] ?? humanizeToken(app.stage)}
                          </StatusChip>
                        </td>
                        <td className="py-2.5 text-gray-600">
                          {app.deadline_at
                            ? formatCalendarDate(app.deadline_at)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="min-w-0 space-y-6">
          <SectionCard
            title={`Waiting on others (showing ${data.waitingTasks.length} of ${data.totalWaitingTasks})`}
            icon="due"
            tone="slate"
          >
            {!data.totalWaitingTasks ? (
              <SectionEmpty>No shared work waiting on others.</SectionEmpty>
            ) : (
              <ul className="space-y-3">
                {data.waitingTasks.map((task) => (
                  <li key={task.id}>
                    <Link className="text-sm font-semibold text-gray-900 hover:text-primary-700 hover:underline" href={taskPath(task.id, "student")}>{task.title}</Link>
                    <p className="text-xs text-gray-600">{taskOwnerRoleLabel(task.owner_role)} · {TASK_STATUS_LABELS[task.status]}</p>
                    {task.due_at && <p className="text-xs text-gray-600">{formatDate(task.due_on || task.due_at)}</p>}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Upcoming Meetings" icon="calendar">
            {upcomingMeetings.length === 0 ? (
              <SectionEmpty>No upcoming meetings scheduled.</SectionEmpty>
            ) : (
              <ul className="space-y-3">
                {upcomingMeetings.map((meeting) => (
                  <li key={meeting.id} className="flex items-start gap-3">
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", TONE_BAR.sky)} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900">
                        {meeting.title}
                      </p>
                      <p className="text-xs text-gray-600">
                        {formatDateTime(meeting.scheduled_start_at)}
                        {meeting.location_text && <> &middot; {meeting.location_text}</>}
                      </p>
                      {(meeting.meeting_attendees ?? []).length > 0 && (
                        <p className="text-xs text-gray-600">
                          With{" "}
                          {(
                            meeting.meeting_attendees as unknown as Array<{
                              users: { first_name: string; last_name: string };
                            }>
                          )
                            .map(
                              (a) =>
                                `${a.users.first_name} ${a.users.last_name}`
                            )
                            .join(", ")}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {/* Notes from the counselor (family-visible) */}
          {notes.length > 0 && (
            <SectionCard title="Notes from your counselor" icon="messages">
              <ul className="space-y-3">
                {notes.map((note) => (
                  <li key={note.id} className="inset">
                    {note.title && (
                      <p className="text-sm font-semibold text-gray-900">
                        {note.title}
                      </p>
                    )}
                    <p className="text-sm text-gray-700 whitespace-pre-wrap">
                      {note.body}
                    </p>
                    <p className="mt-1 text-xs text-gray-600">
                      {formatDate(note.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}

          <ArrowLink icon="settings" href="/student-settings">Notification preferences</ArrowLink>
        </div>
      </div>
    </PageShell>
  );
}
