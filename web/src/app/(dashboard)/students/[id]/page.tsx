import { ArrowLink } from "@/components/ui/arrow-link";
import { taskPriorityLabel } from "@/lib/constants/tasks";
import { notFound } from "next/navigation";
import Link from "next/link";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { DateTile } from "@/components/ui/date-tile";
import { Icon } from "@/components/ui/icon";
import { StatCard } from "@/components/cards/stat-card";
import {
  getStudentByIdCached,
  getStudentMeetings,
  getStudentWorkflows,
  getStaffForSelect,
  getStudentInvitation,
  getFamilyAgreements,
  getFamilyInvoices,
  getBillingTodayIso,
} from "@/lib/db/queries";
import { getDb } from "@/lib/db/client";
import { formatCalendarDate, formatDateTime, humanizeToken } from "@/lib/utils";
import { StatusChip } from "@/components/ui/status-chip";
import { STAGE_LABELS, STAGE_TONES } from "@/lib/constants/applications";
import { formatCents } from "@/lib/agreements/schedule";
import { summarizeReceivables } from "@/lib/billing/aging";
import { isPlaceholderUser, resolveUserAndFirm } from "@/lib/auth/resolve";
import { hasPermission } from "@/modules/permissions/service";
import { StaffAssignmentsCard } from "./staff-assignments-card";
import { PortalInviteCard } from "./portal-invite-card";
import { NotesCard } from "@/components/cards/notes-card";
import { StaffWorkflowList } from "./staff-workflow-list";

interface Props {
  params: Promise<{ id: string }>;
}

/**
 * Student Overview (fix plan 13.0): what a counselor wants at a glance —
 * status, what's overdue or due next, open applications, workflow
 * progress, the next meeting, who's assigned, portal state, and the
 * household's engagement/billing state. Everything deeper lives on its own
 * sub-page (Profile, Colleges, Applications, Essays, Family & Billing).
 */
export default async function StudentOverviewPage({ params }: Props) {
  const { id } = await params;
  const student = await getStudentByIdCached(id);
  if (!student) return notFound();

  const [meetings, workflows, staff, ctx, invitation, agreements, invoices] =
    await Promise.all([
      getStudentMeetings(id),
      getStudentWorkflows(id),
      getStaffForSelect(),
      resolveUserAndFirm(),
      getStudentInvitation(id),
      student.family_id ? getFamilyAgreements(student.family_id) : [],
      student.family_id ? getFamilyInvoices(student.family_id) : [],
    ]);

  const permissionCtx = ctx
    ? { userId: ctx.userId, firmId: ctx.firmId, role: ctx.role, assignedStudentIds: [] }
    : null;
  const canManageStaff =
    !!permissionCtx && hasPermission(permissionCtx, "manage_staff");
  const canManageClients =
    !!permissionCtx && hasPermission(permissionCtx, "manage_clients");

  // Invitation history is not proof of whether an account exists: existing
  // accounts can be linked without an invitation. Use the same placeholder
  // check as sendStudentInvite, keeping provider identity server-side.
  let linkedEmail: string | null = null;
  let portalAccountLinked: boolean | null = false;
  if (student.user_id) {
    const db = getDb();
    const { data: linkedUser, error: linkedUserError } = await db
      .from("users")
      .select("email, auth_provider_user_id")
      .eq("id", student.user_id)
      .single();
    linkedEmail = linkedUser?.email ?? null;
    portalAccountLinked = linkedUserError || !linkedUser
      ? null
      : !isPlaceholderUser(linkedUser.auth_provider_user_id);
  }

  const familyName =
    (student.families as { household_name?: string } | null)?.household_name ??
    "—";
  const now = new Date();
  const overdueCount = student.upcomingTasks.filter(
    (t: { due_at: string | null; status: string }) =>
      t.due_at && new Date(t.due_at) < now && t.status !== "completed"
  ).length;
  const nextDeadline = student.applications
    .map((a: { deadline_at: string | null }) => a.deadline_at)
    .filter((d: string | null): d is string => !!d && new Date(d) >= now)
    .sort()[0];

  const today = await getBillingTodayIso();
  const balance = summarizeReceivables(invoices, today);
  const latestAgreement = agreements[0] ?? null;
  const agreementLine = !latestAgreement
    ? "No agreement sent"
    : latestAgreement.status === "completed"
      ? "Agreement executed"
      : latestAgreement.status === "voided"
        ? "Agreement voided"
        : "Agreement awaiting signature";

  return (
    <>
      <div className="mb-8 grid auto-rows-fr grid-cols-2 gap-3 sm:gap-4 @min-[64rem]/student-body:grid-cols-4">
        <StatCard
          title="Overdue tasks"
          value={overdueCount}
          icon="due"
          tone={overdueCount > 0 ? "rose" : "slate"}
        />
        <StatCard
          title="Applications"
          value={student.applications.length}
          icon="applications"
          href={`/students/${id}/applications`}
        />
        <StatCard
          title="Next deadline"
          icon="calendar"
          value={nextDeadline ? formatCalendarDate(nextDeadline) : "—"}
        />
        <StatCard
          title="Balance due"
          icon="billing"
          value={invoices.length > 0 ? formatCents(balance.open_cents) : "—"}
          subtitle={
            balance.overdue_cents > 0
              ? `${formatCents(balance.overdue_cents)} overdue`
              : agreementLine
          }
          href={`/students/${id}/family`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 @min-[56rem]/student-body:grid-cols-2 @min-[80rem]/student-body:grid-cols-12">
        {/* Left: what needs doing */}
        <div className="min-w-0 space-y-6 @min-[80rem]/student-body:col-span-4">
          <SectionCard
            title="Upcoming tasks"
            icon="tasks"
            count={student.upcomingTasks.length || undefined}
            action={
              <ArrowLink icon="tasks" href={`/students/${id}/tasks`}>
                All tasks
              </ArrowLink>
            }
          >
            {student.upcomingTasks.length === 0 ? (
              <SectionEmpty>Nothing coming up.</SectionEmpty>
            ) : (
              <ul className="row-list">
                {student.upcomingTasks.map(
                  (task: {
                    id: string;
                    title: string;
                    due_at: string | null;
                    due_on?: string | null;
                    priority: string;
                    status: string;
                  }) => {
                    const due = task.due_on || task.due_at;
                    const overdue = !!task.due_at && new Date(task.due_at) < now && task.status !== "completed";
                    return (
                      <li key={task.id} className="list-row justify-start">
                        {due && <DateTile date={due} tone={overdue ? "danger" : undefined} />}
                        <div className="min-w-0 flex-1 basis-32">
                          <p className="break-words text-sm font-semibold text-gray-900">{task.title}</p>
                          <p className="meta">
                            {due ? `${overdue ? "Overdue, was due" : "Due"} ${formatCalendarDate(due)}` : "No due date"}
                          </p>
                        </div>
                        {(task.priority === "urgent" || task.priority === "high") && (
                          <StatusChip tone={task.priority === "urgent" ? "problem" : "attention"}>
                            {taskPriorityLabel(task.priority)}
                          </StatusChip>
                        )}
                      </li>
                    );
                  }
                )}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="Upcoming meetings"
            icon="calendar"
            action={
              <ArrowLink icon="calendar" href={`/students/${id}/meetings`}>
                All meetings
              </ArrowLink>
            }
          >
            {meetings.length === 0 ? (
              <SectionEmpty>No meetings scheduled.</SectionEmpty>
            ) : (
              <ul className="row-list">
                {meetings.map(
                  (m: {
                    id: string;
                    title: string;
                    meeting_type: string;
                    scheduled_start_at: string | null;
                    location_text: string | null;
                  }) => (
                    <li key={m.id} className="list-row block">
                      <p className="break-words text-sm font-semibold text-gray-900">{m.title}</p>
                      <p className="meta">
                        {m.scheduled_start_at ? formatDateTime(m.scheduled_start_at) : "Unscheduled"}
                        {m.location_text && ` · ${m.location_text}`}
                      </p>
                    </li>
                  )
                )}
              </ul>
            )}
          </SectionCard>

          <NotesCard notes={student.recentNotes} studentId={student.id} />
        </div>

        {/* Center: progress */}
        <div className="min-w-0 space-y-6 @min-[80rem]/student-body:col-span-5">
          <SectionCard
            title="Applications"
            icon="applications"
            action={
              <ArrowLink icon="applications" href={`/students/${id}/applications`}>
                All applications
              </ArrowLink>
            }
          >
              {student.applications.length === 0 ? (
                <p className="inset text-sm text-gray-600">
                  No applications yet.{" "}
                  <Link
                    href={`/students/${id}/colleges`}
                    className="link"
                  >
                    Build the college list
                  </Link>{" "}
                  to begin tracking applications.
                </p>
              ) : (
                <ul className="row-list">
                  {student.applications.map(
                    (app: {
                      id: string;
                      stage: string;
                      deadline_at: string | null;
                      colleges: { name: string } | null;
                    }) => (
                      <li key={app.id}>
                        <Link href={`/applications/${app.id}`} className="row-link">
                          <span className="min-w-0 flex-1 basis-40">
                            <span className="block text-sm font-semibold text-gray-900">
                              {(app.colleges as { name: string } | null)?.name ?? "Unknown college"}
                            </span>
                            <span className="meta block">
                              {app.deadline_at ? `Due ${formatCalendarDate(app.deadline_at)}` : "No deadline set"}
                            </span>
                          </span>
                          <StatusChip tone={STAGE_TONES[app.stage] ?? "neutral"}>
                            {STAGE_LABELS[app.stage] ?? humanizeToken(app.stage)}
                          </StatusChip>
                          <Icon name="next" className="row-arrow" />
                        </Link>
                      </li>
                    )
                  )}
                </ul>
              )}
          </SectionCard>

          <SectionCard
            title="Workflows"
            icon="workflows"
            action={
              <ArrowLink icon="workflows" href="/workflows">
                Browse templates
              </ArrowLink>
            }
          >
            <StaffWorkflowList workflows={workflows} canRecover={!!permissionCtx && hasPermission(permissionCtx, "edit_task")} />
          </SectionCard>
        </div>

        {/* Right: people & access */}
        <div className="min-w-0 space-y-6 @min-[80rem]/student-body:col-span-3">
          <StaffAssignmentsCard
            studentId={id}
            assignments={student.staffAssignments}
            staff={staff}
            canManage={canManageStaff}
          />

          <PortalInviteCard
            studentId={id}
            studentEmail={linkedEmail}
            portalAccountLinked={portalAccountLinked}
            invitation={
              invitation
                ? {
                    id: invitation.id,
                    email: invitation.email,
                    status: invitation.status as "pending" | "accepted",
                    sent_at: invitation.sent_at,
                    accepted_at: invitation.accepted_at,
                  }
                : null
            }
            canInvite={canManageClients}
          />

          <SectionCard title="Family" icon="families">
            <div className="space-y-2 text-sm">
              {student.family_id ? (
                <>
                  <Link href={`/families/${student.family_id}`} className="link break-words">
                    {familyName}
                  </Link>
                  <p className="text-gray-700">{agreementLine}</p>
                  <ArrowLink icon="billing" href={`/students/${id}/family`}>
                    Family &amp; billing
                  </ArrowLink>
                </>
              ) : (
                <SectionEmpty>Not linked to a family yet.</SectionEmpty>
              )}
            </div>
          </SectionCard>
        </div>
      </div>
    </>
  );
}
