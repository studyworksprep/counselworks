import Link from "next/link";
import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";
import { taskPath } from "@/lib/constants/task-links";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { ShortcutTiles } from "@/components/cards/shortcut-tiles";
import { FeatureBanner } from "@/components/cards/feature-banner";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import type {
  getParentDashboardData,
  getPortalNotesForFamily,
  getFamilyIntakeData,
  getFamilyProgressData,
  getFamilyWorkflows,
} from "@/lib/db/queries";
import { summarizeChildApplications, type AttentionItem, type ChildApplication } from "@/lib/family/dashboard";
import { FamilyIntakeCard } from "./family-intake-card";
import { NeedsAttention } from "./needs-attention";
import { ChildSummary } from "./child-summary";
import { cn, formatDate, formatDateTime, isOverdue } from "@/lib/utils";

/** Upcoming meetings listed in the household card (the query reads ahead for per-child "next meeting"). */
const MEETINGS_LISTED = 5;

const PRIORITY_DOT: Record<string, string> = {
  high: "bg-danger-500",
  medium: "bg-warning-500",
};

export interface FamilyDashboardViewProps {
  payment?: string;
  data: NonNullable<Awaited<ReturnType<typeof getParentDashboardData>>>;
  notes: Awaited<ReturnType<typeof getPortalNotesForFamily>>;
  intakeChildren: Awaited<ReturnType<typeof getFamilyIntakeData>>;
  progress: Awaited<ReturnType<typeof getFamilyProgressData>>;
  familyWorkflows: Awaited<ReturnType<typeof getFamilyWorkflows>>;
  attention: { items: AttentionItem[]; hiddenTaskCount: number };
  myOpenTaskCount: number;
  today: string;
}

/**
 * The family dashboard, drawn from already-loaded data (page.tsx reads
 * it). Presentation only, so it can be rendered with sample data for design
 * review.
 */
export function FamilyDashboardView({
  payment,
  data,
  notes,
  intakeChildren,
  progress,
  familyWorkflows,
  attention,
  myOpenTaskCount,
  today,
}: FamilyDashboardViewProps) {
  const { students, tasks, upcomingMeetings } = data;

  return (
    <PageShell
      title="Family Dashboard"
      description="Overview of your children's college counseling progress"
    >
      {/* Checkout return banners (fix plan 12.5). "Submitted" is honest:
          the invoice flips to Paid only when the verified webhook lands. */}
      {payment === "submitted" && (
        <div role="status" className="mb-6 rounded-xl bg-success-50 px-4 py-3 text-sm font-medium text-success-800">
          Payment submitted — your invoice will show as paid once the
          payment is confirmed (usually within a few seconds).
        </div>
      )}
      {payment === "canceled" && (
        <div role="status" className="mb-6 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
          Payment canceled — your invoice is unchanged.
        </div>
      )}

      {/* First on the page so an overdue payment or an unsigned agreement
          is above the fold on a phone (parent portal rework). */}
      <NeedsAttention items={attention.items} hiddenTaskCount={attention.hiddenTaskCount} />

      <ShortcutTiles
        className="mb-8"
        label="Family quick actions"
        shortcuts={[
          { href: "/family-tasks", label: "Your open work", icon: "tasks", count: myOpenTaskCount },
          { href: "/family-booking", label: "Book a meeting", icon: "schedule" },
          { href: "/family-billing", label: "Billing & agreements", icon: "billing" },
          { href: "/family-messages", label: "Message your counselor", icon: "messages" },
        ]}
      />

      {/* Per-child summary: replaces the household stat tiles, which
          counted "0 active applications" for a child holding a decision. */}
      <section aria-labelledby="family-children-heading">
        <h2 id="family-children-heading" className="mb-3 text-xl font-bold text-ink-900">
          {students.length === 1 ? "Your student" : "Your students"}
        </h2>
        {students.length === 0 ? (
          <p className="text-sm text-gray-600">
            Your counselor hasn&rsquo;t linked a student to your household yet.
          </p>
        ) : (
          <div className={students.length > 1 ? "grid grid-cols-1 gap-4 xl:grid-cols-2" : undefined}>
            {students.map((child) => {
              const apps = (progress.find((p) => p.student.id === child.id)?.applications ??
                []) as unknown as ChildApplication[];
              const workflows =
                familyWorkflows.find((item) => item.student.id === child.id)?.workflows ?? [];
              const meeting = upcomingMeetings.find((m) => m.student_id === child.id) ?? null;
              return (
                <ChildSummary
                  key={child.id}
                  child={child}
                  wide={students.length === 1}
                  applications={summarizeChildApplications(apps, today)}
                  nextMeeting={meeting}
                  plan={
                    workflows.length
                      ? {
                          completed: workflows.reduce((sum, wf) => sum + wf.completed_steps, 0),
                          total: workflows.reduce((sum, wf) => sum + wf.total_steps, 0),
                        }
                      : null
                  }
                />
              );
            })}
          </div>
        )}
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Tasks */}
        <SectionCard
          className="lg:col-span-2"
          title="Open Tasks"
          icon="tasks"
          action={<ArrowLink href="/family-tasks">All family tasks</ArrowLink>}
        >
          {tasks.length === 0 ? (
            <SectionEmpty>No open tasks right now. Check back later!</SectionEmpty>
          ) : (
            <ul className="space-y-2">
              {tasks.map((task) => {
                const overdue = task.due_at && isOverdue(task.due_at);
                const s = task.students as
                  | { first_name: string }
                  | { first_name: string }[]
                  | null;
                const studentName = s
                  ? Array.isArray(s)
                    ? s[0]?.first_name
                    : s.first_name
                  : null;

                return (
                  <li key={task.id}>
                    <Link
                      href={taskPath(task.id, "family")}
                      className="group flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-gray-200 px-3 py-2.5 transition-colors hover:border-primary-200 hover:bg-primary-50/50"
                    >
                      <span
                        aria-hidden="true"
                        className={cn("h-2.5 w-2.5 shrink-0 rounded-full", PRIORITY_DOT[task.priority] ?? "bg-gray-300")}
                      />
                      <span className="min-w-0 flex-1 basis-40 text-sm font-semibold text-gray-900">
                        {task.title}
                        {studentName && (
                          <span className="ml-2 text-xs font-normal text-gray-600">
                            ({studentName})
                          </span>
                        )}
                      </span>
                      {overdue && <Badge variant="danger">Overdue</Badge>}
                      {task.due_at && (
                        <span className="text-xs text-gray-600">
                          {formatDate(task.due_on || task.due_at)}
                        </span>
                      )}
                      <Icon
                        name="next"
                        className="h-4 w-4 text-gray-500 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-600"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        {/* Upcoming meetings */}
        <SectionCard
          title="Upcoming Meetings"
          icon="calendar"
          action={
            // Self-booking (fix plan 13.1)
            <LinkButton size="sm" variant="outline" icon="schedule" href="/family-booking">
              Book a meeting
            </LinkButton>
          }
        >
            {upcomingMeetings.length === 0 ? (
              <SectionEmpty>No upcoming meetings scheduled.</SectionEmpty>
            ) : (
              <ul className="space-y-3">
                {upcomingMeetings.slice(0, MEETINGS_LISTED).map((meeting) => {
                  const s = meeting.students as
                    | { first_name: string }
                    | { first_name: string }[]
                    | null;
                  const studentName = s
                    ? Array.isArray(s)
                      ? s[0]?.first_name
                      : s.first_name
                    : null;

                  return (
                    <li
                      key={meeting.id}
                      className="border-b border-gray-100 pb-3 last:border-0"
                    >
                      <p className="text-sm font-medium text-gray-900">
                        {meeting.title}
                        {studentName && (
                          <span className="ml-2 text-xs font-normal text-gray-500">
                            ({studentName})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatDateTime(meeting.scheduled_start_at)}
                        {meeting.location_text && (
                          <> &middot; {meeting.location_text}</>
                        )}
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
                  );
                })}
              </ul>
            )}
        </SectionCard>
      </div>

      <FeatureBanner
        className="mt-6"
        icon="interview"
        title="Your parent interview"
        description="Share family priorities and your own observations, and see the stories your student chooses to share."
        href="/family-interview"
        action="Open interview"
      />
      <FamilyIntakeCard childProfiles={intakeChildren} />

      {/* Notes from the counselor (family-visible) */}
      {notes.length > 0 && (
        <SectionCard className="mt-6" title="Notes from your counselor" icon="messages">
            <ul className="space-y-3">
              {notes.map((note) => (
                <li
                  key={note.id}
                  className="rounded-xl bg-canvas px-4 py-3"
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
        </SectionCard>
      )}
    </PageShell>
  );
}
