import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { StatCard } from "@/components/cards/stat-card";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { LinkButton } from "@/components/ui/link-button";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { StatusChip } from "@/components/ui/status-chip";
import { TONE_BAR, type AreaTone } from "@/components/ui/area-tones";
import type {
  getRecentActivity,
  getUpcomingMeetingsForUser,
  getTodayAgenda,
} from "@/lib/db/queries";
import type {
  getCounselorDashboardStats,
  getFirmDashboardStats,
} from "@/modules/reports/service";
import { cn, formatDate, formatDateTime, humanizeToken } from "@/lib/utils";

type FirmStats = Awaited<ReturnType<typeof getFirmDashboardStats>>;
type CounselorStats = Awaited<ReturnType<typeof getCounselorDashboardStats>>;
type AgendaItem = Awaited<ReturnType<typeof getTodayAgenda>>[number];

export type DashboardViewProps = {
  activity: Awaited<ReturnType<typeof getRecentActivity>>;
  meetings: Awaited<ReturnType<typeof getUpcomingMeetingsForUser>>;
  agenda: AgendaItem[];
  /** The review queue: null when it could not be read. */
  reviewCount: number | null;
} & (
  | { firmWide: true; stats: FirmStats }
  | { firmWide: false; stats: CounselorStats }
);

/** Recent Activity rows deep-link to their entities (fix plan 8.2). */
function activityHref(entityType: string, entityId: string): string | null {
  switch (entityType) {
    case "student":
      return `/students/${entityId}`;
    case "application":
      return `/applications/${entityId}`;
    case "document":
      return "/documents";
    case "meeting":
      return "/calendar";
    case "student_invitation":
    case "family_invitation":
      return "/families";
    case "proposal":
      return `/proposals/${entityId}`;
    case "student_workflow":
      return "/workflows";
    default:
      return null;
  }
}

/** Each activity row wears the icon of the area it happened in. */
const ACTIVITY_ICONS: Record<string, IconName> = {
  student: "students",
  application: "applications",
  document: "documents",
  meeting: "calendar",
  student_invitation: "families",
  family_invitation: "families",
  proposal: "proposals",
  student_workflow: "workflows",
  task: "tasks",
  essay: "essays",
  message: "messages",
};

function agendaLook(item: AgendaItem): {
  icon: IconName;
  tone?: AreaTone;
  chip: React.ReactNode;
} {
  if (item.kind === "meeting") {
    return { icon: "calendar", chip: <StatusChip tone="active" icon="person">Meeting</StatusChip> };
  }
  if (item.kind === "deadline") {
    return { icon: "applications", chip: <StatusChip tone="attention" icon="clock">Deadline</StatusChip> };
  }
  return item.overdue
    ? { icon: "due", tone: "rose", chip: <StatusChip tone="problem">Overdue</StatusChip> }
    : { icon: "tasks", chip: <StatusChip tone="attention" icon="clock">Due</StatusChip> };
}

/**
 * The staff dashboard, drawn from already-loaded data (page.tsx reads it).
 * Presentation only, so it can be rendered with sample data for design
 * review.
 */
export function DashboardView(props: DashboardViewProps) {
  const { activity, meetings, agenda, reviewCount } = props;
  const caseload = props.firmWide ? (props.stats.students_by_counselor ?? []) : [];
  const caseloadMax = Math.max(1, ...caseload.map((c) => c.count));

  return (
    <PageShell
      title="Dashboard"
      description={props.firmWide ? "Overview of your counseling firm" : "Your students, tasks, and upcoming work"}
      actions={
        <LinkButton
          href="/tasks/review"
          variant={reviewCount ? "primary" : "outline"}
          icon="approve"
        >
          {reviewCount === null ? "Review queue" : `Needs review (${reviewCount})`}
        </LinkButton>
      }
    >
      {reviewCount === null && (
        <p role="status" className="mb-4 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm font-medium text-warning-800">
          <Link className="underline" href="/tasks/review">
            Review queue unavailable — try again
          </Link>
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {props.firmWide ? (
          <FirmStatCards stats={props.stats} />
        ) : (
          <CounselorStatCards stats={props.stats} />
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Today agenda (fix plan 8.3): the morning screen — every item
              links to where the work happens. */}
          <SectionCard
            title="Today"
            icon="due"
            tone="indigo"
            count={agenda.length || undefined}
            action={<ArrowLink icon="tasks" href="/tasks">All tasks</ArrowLink>}
          >
            {agenda.length === 0 ? (
              <SectionEmpty>
                Nothing due today — no overdue tasks, meetings, or deadlines
                inside a week.
              </SectionEmpty>
            ) : (
              <ul className="space-y-2">
                {agenda.map((item) => {
                  const look = agendaLook(item);
                  return (
                    <li key={`${item.kind}-${item.id}`}>
                      <Link
                        href={item.href}
                        className="group flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-gray-200 px-3 py-2.5 transition-colors hover:border-primary-200 hover:bg-primary-50/50"
                      >
                        <IconTile icon={look.icon} tone={look.tone} />
                        <span className="min-w-0 flex-1 basis-40">
                          <span className="block text-sm font-semibold text-gray-900">
                            {item.title}
                          </span>
                          {item.subtitle && (
                            <span className="block text-xs text-gray-600">{item.subtitle}</span>
                          )}
                        </span>
                        {look.chip}
                        {item.at && (
                          <span className="whitespace-nowrap text-xs text-gray-600">
                            {item.dateOnly ? `${formatDate(item.dateOnly)} · End of day` : formatDateTime(item.at)}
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

          <SectionCard title="Recent Activity" icon="refresh" tone="slate">
            {activity.length === 0 ? (
              <SectionEmpty>
                No recent activity. Activity will appear here as you start managing
                students and applications.
              </SectionEmpty>
            ) : (
              <ul className="divide-y divide-gray-100">
                {activity.map((event) => {
                  const label = ((event.metadata_json as {
                    label?: string;
                  } | null)?.label as string) ?? null;
                  const href = activityHref(event.entity_type, event.entity_id);
                  const body = label ?? (
                    <>
                      <span className="font-medium">
                        {humanizeToken(event.action_type)}
                      </span>{" "}
                      <span className="text-gray-600">{event.entity_type}</span>
                    </>
                  );
                  return (
                    <li key={event.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                      <IconTile icon={ACTIVITY_ICONS[event.entity_type] ?? "dashboard"} size="sm" />
                      <div className="min-w-0 flex-1">
                        {href ? (
                          <Link href={href} className="text-sm text-gray-900 hover:text-primary-700 hover:underline">
                            {body}
                          </Link>
                        ) : (
                          <p className="text-sm text-gray-900">{body}</p>
                        )}
                      </div>
                      <span className="whitespace-nowrap text-xs text-gray-600">
                        {formatDateTime(event.created_at)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard
            title="Upcoming Meetings"
            icon="calendar"
            action={<ArrowLink href="/calendar">Calendar</ArrowLink>}
          >
            {meetings.length === 0 ? (
              <SectionEmpty>No upcoming meetings scheduled.</SectionEmpty>
            ) : (
              <ul className="space-y-3">
                {meetings.map(
                  (meeting: { id: string; title: string; scheduled_start_at: string }) => (
                    <li key={meeting.id} className="flex items-start gap-3">
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", TONE_BAR.sky)} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900">{meeting.title}</p>
                        <p className="text-xs text-gray-600">
                          {formatDateTime(meeting.scheduled_start_at)}
                        </p>
                      </div>
                    </li>
                  )
                )}
              </ul>
            )}
          </SectionCard>

          {caseload.length > 0 && (
            <SectionCard
              title="Caseload by Counselor"
              icon="caseload"
              action={<ArrowLink href="/caseload">Caseload</ArrowLink>}
            >
              <ul className="space-y-3">
                {caseload.map((c) => (
                  <li key={c.counselor_name}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-700">{c.counselor_name}</span>
                      <span className="font-semibold text-ink-900">{c.count}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                      <div
                        className={cn("h-full rounded-full", TONE_BAR.teal)}
                        style={{ width: `${Math.round((c.count / caseloadMax) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
        </div>
      </div>
    </PageShell>
  );
}

function FirmStatCards({ stats }: { stats: FirmStats }) {
  return (
    <>
      <StatCard
        title="Active Students"
        icon="students"
        value={stats.active_students}
        subtitle="Across all counselors"
        href="/students?status=active"
      />
      <StatCard
        title="Upcoming Deadlines"
        icon="applications"
        value={stats.upcoming_deadlines}
        subtitle="Tasks + applications, 30 days"
        href="/applications?due=soon"
      />
      <StatCard
        title="Overdue Tasks"
        icon="due"
        tone={stats.overdue_tasks > 0 ? "rose" : "emerald"}
        value={stats.overdue_tasks}
        subtitle={stats.overdue_tasks > 0 ? "Requires attention" : "All caught up"}
        href="/tasks?status=pending"
      />
      <StatCard
        title="Active Workflows"
        icon="workflows"
        value={stats.active_workflows}
        href="/workflows"
        subtitle={
          stats.stalled_workflows > 0
            ? `${stats.stalled_workflows} past due`
            : "On track"
        }
      />
    </>
  );
}

function CounselorStatCards({ stats }: { stats: CounselorStats }) {
  return (
    <>
      <StatCard
        title="My Students"
        icon="students"
        value={stats.my_students}
        subtitle="Assigned to me"
        href="/students"
      />
      <StatCard
        title="Due Today"
        icon="tasks"
        value={stats.due_today}
        subtitle="Tasks on my plate"
        href="/tasks"
      />
      <StatCard
        title="Overdue"
        icon="due"
        tone={stats.overdue > 0 ? "rose" : "emerald"}
        value={stats.overdue}
        subtitle={stats.overdue > 0 ? "Behind on my tasks" : "All caught up"}
        href="/tasks"
      />
      <StatCard
        title="Workflow Steps This Week"
        icon="workflows"
        value={stats.workflow_steps_due_this_week}
        subtitle="My actionable tasks · next 7 calendar days"
        href="/tasks?work=workflow-week"
      />
    </>
  );
}
