import Link from "next/link";
import { PanelHeading, SectionCard } from "@/components/cards/section-card";
import { SummaryPanel } from "@/components/cards/summary-panel";
import { DownloadButton } from "@/components/documents/download-button";
import { PageShell } from "@/components/layout/page-shell";
import { OpenDocumentRequests } from "@/components/portal/open-document-requests";
import { ArrowLink } from "@/components/ui/arrow-link";
import { IconTile } from "@/components/ui/icon-tile";
import type { IconName } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import type { TaskResourceKind, TaskResourceLink, TaskSurface } from "@/lib/constants/task-links";
import { taskPriorityLabel } from "@/lib/constants/tasks";
import type { getTaskDetail } from "@/lib/db/queries";
import { taskActions, taskHeadline } from "@/lib/tasks/detail";
import type { TaskDue } from "@/lib/tasks/portal-board";
import { formatCalendarDate, formatTimeZone } from "@/lib/utils";
import { TaskCompleteButton, TaskCompletionSettings, TaskDeliverableActions, TaskResourcePicker } from "./task-detail-actions";

export type TaskDetailData = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>;

const LIST_PATH: Record<TaskSurface, string> = {
  staff: "/tasks", student: "/student-tasks", family: "/family-tasks",
};

const RESOURCE: Record<TaskResourceKind, { icon: IconName; label: string }> = {
  essay: { icon: "essays", label: "Essay" },
  document: { icon: "documents", label: "Document" },
  document_request: { icon: "documents", label: "Document request" },
  application: { icon: "applications", label: "Application" },
};

function headlineIcon(status: string, held: boolean, overdue: boolean): IconName {
  if (status === "completed") return "check";
  if (status === "cancelled") return "close";
  if (held) return "due";
  if (status === "submitted") return "send";
  if (status === "changes_requested") return "edit";
  return overdue ? "warning" : "tasks";
}

/** One task: where it stands and the next move on top, the work itself below. */
export function TaskDetailView({ detail, due, setup }: {
  detail: TaskDetailData;
  due: TaskDue;
  /** Staff only: what the task can link to and who can review it. */
  setup: { choices: TaskResourceLink[]; reviewers: { id: string; name: string }[] } | null;
}) {
  const { task, resource, request, application, surface } = detail;
  const actions = taskActions(task, detail);
  const open = !["completed", "cancelled"].includes(task.status);
  const overdue = open && due.group === "overdue";
  const headline = taskHeadline(task, detail, overdue);
  const held = task.owner_pending || task.needs_attention || (open && task.dependency_blocked);
  const deliverable = (
    <TaskDeliverableActions id={task.id} mode={task.completion_mode} actions={actions}
      expected={task.submitted_version_id || task.submitted_document_id} />
  );
  // Reviewing needs the submission beside it; every other action sits in the panel.
  const panelActions = !actions.review && (actions.submit || actions.reopen || actions.retry);
  const feedback = resource ? task.review_feedback : null;
  const submission = actions.review || feedback || detail.submittedEssay || detail.submittedDocument;
  const related = application || detail.workflowName;

  return (
    <PageShell
      title={task.title}
      description={detail.studentName && surface !== "student" ? `For ${detail.studentName}` : undefined}
      actions={<ArrowLink back href={LIST_PATH[surface]}>Back to tasks</ArrowLink>}
    >
      <div className="max-w-6xl space-y-6 [overflow-wrap:anywhere]">
        <SummaryPanel
          headingId="task-status"
          label="Status"
          icon={headlineIcon(task.status, !!held, overdue)}
          tone={headline.tone}
          tinted={headline.tone !== "neutral" && headline.tone !== "muted"}
          title={headline.title}
          detail={headline.detail}
          action={(actions.complete || panelActions) && (
            <div className="flex w-full flex-wrap gap-3 sm:w-auto">
              {actions.complete && <TaskCompleteButton key={task.id} id={task.id} />}
              {panelActions && deliverable}
            </div>
          )}
          facts={[
            {
              label: "Due date",
              value: due.day ? (
                <>
                  {formatCalendarDate(due.day)}
                  {open && (
                    <span className={overdue ? "block text-danger-700" : "block font-normal text-gray-600"}>{due.timing}</span>
                  )}
                  {task.due_on && (
                    <span className="block text-xs font-normal text-gray-600">
                      End of day ({formatTimeZone(task.due_timezone, task.due_at)})
                    </span>
                  )}
                </>
              ) : "No due date",
            },
            { label: "Responsible person", value: detail.ownerName },
            { label: "Priority", value: taskPriorityLabel(task.priority) },
            ...(task.completion_mode === "review_required" ? [{ label: "Reviewer", value: detail.reviewerName }] : []),
          ]}
        />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            {detail.nextActions.length > 0 && (
              <SectionCard title="Up next" icon="workflows" headingId="task-next">
                <ul className="row-list">
                  {detail.nextActions.map((next, index) => (
                    <li key={index} className="list-row">
                      {next.href
                        ? <Link className="link font-semibold" href={next.href}>{next.title}</Link>
                        : <span className="font-semibold text-gray-900">{next.title}</span>}
                      <span className="meta">{next.owner}</span>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            )}

            {submission && (
              <SectionCard
                title={actions.review ? "Your review" : "Submitted work"}
                icon="approve" tone={actions.review ? "indigo" : "slate"} headingId="task-review"
              >
                <div className="space-y-4">
                  {feedback && (
                    <div className={task.status === "changes_requested" ? "callout callout-warning" : "callout"}>
                      <p className="font-semibold">Reviewer feedback</p>
                      <p className="mt-1 whitespace-pre-wrap">{feedback}</p>
                    </div>
                  )}
                  {detail.submittedEssay && (
                    <details className="panel p-4" open={actions.review}>
                      <summary>Submitted essay — version {detail.submittedEssay.version_number}</summary>
                      <p className="mt-3 max-w-prose whitespace-pre-wrap leading-relaxed text-gray-800">{detail.submittedEssay.body}</p>
                    </details>
                  )}
                  {detail.submittedDocument && (
                    <div className="list-row">
                      <p className="min-w-0 text-sm font-semibold text-gray-900">Submitted document: {detail.submittedDocument.title}</p>
                      <DownloadButton documentId={detail.submittedDocument.id} />
                    </div>
                  )}
                  {actions.review && deliverable}
                </div>
              </SectionCard>
            )}

            {request?.status === "requested" && !detail.isStaff && (
              <OpenDocumentRequests requests={[request]} taskId={task.id} showStudent={surface === "family"} />
            )}

            <SectionCard title="Instructions" icon="tasks" headingId="task-instructions">
              {task.description
                ? <p className="max-w-prose whitespace-pre-wrap leading-relaxed text-gray-800">{task.description}</p>
                : <p className="inset text-sm text-gray-600">No additional instructions.</p>}
              {resource && (
                <div className="list-row mt-5">
                  <IconTile icon={RESOURCE[resource.kind].icon} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="meta">{RESOURCE[resource.kind].label}</p>
                    <p className="text-sm font-semibold text-gray-900">{resource.title}</p>
                    {request?.status === "fulfilled" && <p className="mt-0.5 text-sm text-success-800">The requested document has been uploaded.</p>}
                  </div>
                  {resource.kind === "document"
                    ? <DownloadButton documentId={resource.id} />
                    : <LinkButton size="sm" variant="outline" href={resource.href} trailingIcon="next">{resource.action}</LinkButton>}
                </div>
              )}
              {!resource && detail.hasLinkedWork && (
                <p className="callout mt-5">
                  {detail.isStaff
                    ? "Linked work is unavailable to your account."
                    : "Linked work is unavailable to your account. Ask your counselor for help."}
                </p>
              )}
            </SectionCard>

            {task.application_next_step_id && <p className="callout">This task follows the student’s next-step sharing choice. Completion does not confirm enrollment, payment, or delivery. Record the outcome in the decision and enrollment workspace.</p>}
            {task.follow_through_item_id && <p className="callout">This follow-up stays linked to its tracking item. Parent access follows the student’s sharing choice. Completing it does not confirm that the college received a material.</p>}
            {task.essay_feedback_id && <p className="callout">This revision task preserves its source feedback and essay version. It is visible to the student and counseling team. Completing it does not resolve the comment or approve the essay.</p>}
          </div>

          <div className="min-w-0 space-y-6">
            {related && (
              <section className="surface space-y-4 p-5" aria-labelledby="task-related">
                <PanelHeading title="Part of" icon="link" tone="slate" id="task-related" />
                <dl className="space-y-3 text-sm">
                  {application && (
                    <div>
                      <dt className="text-xs font-medium text-gray-600">College / application</dt>
                      <dd className="mt-0.5"><Link className="link font-semibold" href={application.href}>{application.title}</Link></dd>
                    </div>
                  )}
                  {detail.workflowName && (
                    <div>
                      <dt className="text-xs font-medium text-gray-600">Plan</dt>
                      <dd className="mt-0.5 font-semibold text-gray-900">{detail.workflowName}</dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            <section className="surface space-y-3 p-5" aria-labelledby="task-help">
              <PanelHeading title="Questions?" icon="messages" id="task-help" />
              <p className="text-sm text-gray-600">Start a message with this task attached.</p>
              <LinkButton variant="outline" size="sm" icon="messages"
                href={`${surface === "staff" ? "/messages" : `/${surface}-messages`}?task=${encodeURIComponent(task.id)}`}>
                Ask about this task
              </LinkButton>
            </section>

            {setup && (
              <section className="surface space-y-5 p-5" aria-labelledby="task-setup">
                <PanelHeading title="Task setup" icon="settings" id="task-setup" />
                <TaskResourcePicker key={task.id} taskId={task.id} choices={setup.choices}
                  selected={task.related_entity_type && task.related_entity_id
                    ? `${task.related_entity_type}:${task.related_entity_id}`
                    : task.application_id ? `application:${task.application_id}` : ""} />
                <div className="border-t border-gray-200 pt-5">
                  <TaskCompletionSettings id={task.id} mode={task.completion_mode} reviewer={task.reviewer_user_id} reviewers={setup.reviewers}
                    started={task.status !== "pending" || !!task.submitted_version_id || !!task.submitted_document_id} />
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
