import { ArrowLink } from "@/components/ui/arrow-link";
import { TASK_STATUS_LABELS, taskOwnerRoleLabel } from "@/lib/constants/tasks";
import Link from "next/link";
import { taskPath } from "@/lib/constants/task-links";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { StatCard } from "@/components/cards/stat-card";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  getStudentPortalData,
  getPortalNotesForStudent,
  getStudentEssays,
} from "@/lib/db/queries";
import { StudentEssaysSummary } from "@/components/essays/student-essays-summary";
import { formatCalendarDate, formatDate, formatDateTime, humanizeToken, isOverdue } from "@/lib/utils";
import { StatusChip } from "@/components/ui/status-chip";
import { ROUND_FULL_LABELS, STAGE_LABELS, STAGE_TONES } from "@/lib/constants/applications";

export default async function StudentDashboardPage() {
  const [data, notes, essays] = await Promise.all([
    getStudentPortalData(),
    getPortalNotesForStudent(),
    getStudentEssays(),
  ]);

  if (!data) {
    redirect("/sign-in");
  }

  const { student, tasks, overdueTasks, applications, upcomingMeetings } = data;


  return (
    <PageShell
      title={`Welcome, ${student.first_name}`}
      description={`${student.school_name ? student.school_name + " · " : ""}Class of ${student.graduation_year}`}
    >
      {/* Stats row */}
      <Link href="/student-interview" className="mb-6 block rounded-xl border border-primary-100 bg-primary-50 p-5 text-primary-900"><span className="font-semibold">Your interview and story bank</span><span className="mt-1 block text-sm">Explore your priorities, keep meaningful experiences, and answer follow-up questions from your counselor.</span></Link>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="My open work"
          href="/student-tasks"
          value={data.totalTasks}
          subtitle={
            overdueTasks > 0 ? `${overdueTasks} overdue` : "You're on track"
          }
        />
        <StatCard
          title="Applications"
          value={data.activeApplicationCount}
          subtitle="In progress"
        />
        <StatCard
          title="Total Schools"
          value={data.totalSchools}
          subtitle="On your list"
        />
        <StatCard
          title="Upcoming Meetings"
          value={data.totalMeetings}
          subtitle={
            upcomingMeetings[0]
              ? formatDate(upcomingMeetings[0].scheduled_start_at)
              : "None scheduled"
          }
        />
      </div>

      <StudentEssaysSummary essays={essays} />

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Tasks */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900">
              My work (showing {tasks.length} of {data.totalTasks})
            </h2>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-sm text-gray-500">
                No open work assigned to you. <Link className="underline" href="/student-messages">Ask your counselor about next steps</Link>.
              </p>
            ) : (
              <ul className="space-y-3">
                {tasks.map((task) => {
                  const overdue = task.due_at && isOverdue(task.due_at);
                  return (
                    <li
                      key={task.id}
                      className="flex items-center justify-between border-b border-gray-100 pb-3 last:border-0"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`h-2 w-2 rounded-full ${
                            task.priority === "high"
                              ? "bg-danger-500"
                              : task.priority === "medium"
                                ? "bg-warning-500"
                                : "bg-gray-300"
                          }`}
                        />
                        <span className="text-sm text-gray-900">
                          {<Link className="hover:underline" href={taskPath(task.id, "student")}>{task.title}</Link>}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {overdue && (
                          <Badge variant="danger">Overdue</Badge>
                        )}
                        {task.due_at && (
                          <span className="text-xs text-gray-500">
                            {formatDate(task.due_on || task.due_at)}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold">Waiting on others (showing {data.waitingTasks.length} of {data.totalWaitingTasks})</h2></CardHeader>
          <CardContent><ul className="space-y-3">{data.waitingTasks.map(task => <li key={task.id}>
            <Link className="text-sm underline" href={taskPath(task.id, "student")}>{task.title}</Link>
            <p className="text-xs text-gray-500">{taskOwnerRoleLabel(task.owner_role)} · {TASK_STATUS_LABELS[task.status]}</p>
            {task.due_at && <p className="text-xs text-gray-500">{formatDate(task.due_on || task.due_at)}</p>}
          </li>)}</ul>{!data.totalWaitingTasks && <p className="text-sm text-gray-500">No shared work waiting on others.</p>}</CardContent>
        </Card>
        {/* Upcoming meetings */}
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900">
              Upcoming Meetings
            </h2>
          </CardHeader>
          <CardContent>
            {upcomingMeetings.length === 0 ? (
              <p className="text-sm text-gray-500">
                No upcoming meetings scheduled.
              </p>
            ) : (
              <ul className="space-y-3">
                {upcomingMeetings.map((meeting) => (
                  <li
                    key={meeting.id}
                    className="border-b border-gray-100 pb-3 last:border-0"
                  >
                    <p className="text-sm font-medium text-gray-900">
                      {meeting.title}
                    </p>
                    <p className="text-xs text-gray-500">
                      {formatDateTime(meeting.scheduled_start_at)}
                      {meeting.location_text && <> &middot; {meeting.location_text}</>}
                    </p>
                    {(meeting.meeting_attendees ?? []).length > 0 && (
                      <p className="text-xs text-gray-500">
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
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Applications */}
      <Card className="mt-8">
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">
            My Applications
          </h2>
        </CardHeader>
        <CardContent>
          {applications.length === 0 ? (
            <p className="text-sm text-gray-500">
              No applications yet. Your counselor will help you build your list.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-gray-500">
                    <th className="pb-2 font-medium">School</th>
                    <th className="pb-2 font-medium">Type</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2 font-medium">Deadline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {applications.map((app) => (
                    <tr key={app.id}>
                      <td className="py-2.5 font-medium text-gray-900">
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
                      <td className="py-2.5 text-gray-600">
                        {ROUND_FULL_LABELS[app.application_type] ??
                          humanizeToken(app.application_type)}
                      </td>
                      <td className="py-2.5">
                        <StatusChip tone={STAGE_TONES[app.stage] ?? "neutral"}>
                          {STAGE_LABELS[app.stage] ?? humanizeToken(app.stage)}
                        </StatusChip>
                      </td>
                      <td className="py-2.5 text-gray-500">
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
        </CardContent>
      </Card>

      {/* Notes from the counselor (family-visible) */}
      {notes.length > 0 && (
        <Card className="mt-8">
          <CardHeader>
            <h3 className="font-semibold text-gray-900">
              Notes from your counselor
            </h3>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {notes.map((note) => (
                <li
                  key={note.id}
                  className="border-b border-gray-100 pb-3 last:border-0"
                >
                  {note.title && (
                    <p className="text-sm font-medium text-gray-900">
                      {note.title}
                    </p>
                  )}
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                    {note.body}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {formatDate(note.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <div className="mt-8 max-w-2xl">
        <ArrowLink icon="settings" href="/student-settings">Notification preferences</ArrowLink>
      </div>

    </PageShell>
  );
}
