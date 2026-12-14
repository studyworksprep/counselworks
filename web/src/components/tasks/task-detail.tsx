import { LinkButton } from "@/components/ui/link-button";
import { getTaskOwnerChoices } from "@/lib/actions/tasks";
import { isStaffRole } from "@/lib/auth/resolve";
import { TASK_STATUS_LABELS, taskPriorityLabel } from "@/lib/constants/tasks";
import { DownloadButton } from "@/app/(student-portal)/student-documents/download-button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { OpenDocumentRequests } from "@/components/portal/open-document-requests";
import { getTaskDetail, getTaskResourceChoices } from "@/lib/db/queries";
import { formatDate, formatTimeZone } from "@/lib/utils";
import { taskPath, type TaskSurface } from "@/lib/constants/task-links";
import { TaskCompleteButton, TaskResourcePicker, TaskDeliverableActions, TaskCompletionSettings } from "./task-detail-actions";

export async function TaskDetail({ id, surface }: { id: string; surface: TaskSurface }) {
  const detail = await getTaskDetail(id);
  if (!detail || detail.surface !== surface) notFound();
  const { task, resource, request } = detail;
  const choices = detail.isStaff && !task.follow_through_item_id && !task.application_next_step_id ? await getTaskResourceChoices(id) : [];
  const reviewers = detail.isStaff ? (await getTaskOwnerChoices(task.student_id)).choices.filter(c => c.ready && isStaffRole(c.role)) : [];
  const messagePath = surface === "staff" ? "/messages" : `/${surface}-messages`;
  return <PageShell title={task.title} description={detail.studentName ?? "Task"}>
    <div className="mx-auto max-w-3xl space-y-6 break-words [overflow-wrap:anywhere]">
      <LinkButton variant="ghost" size="sm" icon="back" href={taskPath(id, surface).replace(`/${encodeURIComponent(id)}`, "")}>Back to tasks</LinkButton>
      {task.owner_pending && <Alert variant="warning">Awaiting owner resolution. This task is not published.</Alert>}
      <Card><CardContent>
        <dl className="detail-grid">
          <div><dt>Responsible person</dt><dd>{detail.ownerName}</dd></div>
          <div><dt>Status</dt><dd>{TASK_STATUS_LABELS[task.status] || task.status}</dd></div>
          <div><dt>Due date</dt><dd>{task.due_at ? formatDate(task.due_on || task.due_at) : "No due date"}{task.due_on && ` · End of day (${formatTimeZone(task.due_timezone, task.due_at)})`}</dd></div>
          <div><dt>Priority</dt><dd>{taskPriorityLabel(task.priority)}</dd></div>
          {detail.application && <div><dt>College / application</dt><dd><Link className="link" href={detail.application.href}>{detail.application.title}</Link></dd></div>}
          {detail.workflowName && <div><dt>Plan</dt><dd>{detail.workflowName}</dd></div>}
          {task.completion_mode === "review_required" && <div><dt>Reviewer</dt><dd>{detail.reviewerName}</dd></div>}
        </dl>
        <h2 className="subsection-title mt-6">Instructions</h2>
        <p className="mt-2 whitespace-pre-wrap text-gray-700">{task.description || "No additional instructions."}</p>
      </CardContent></Card>
      <Card><CardContent>
        <h2 className="subsection-title mb-3">Next action</h2>
        {detail.nextActions.map((next,index)=><p className="mb-3 text-sm" key={index}>{next.href ? <Link className="link" href={next.href}>{next.title}</Link> : next.title} — {next.owner}</p>)}
        {resource && <div className="mb-4"><p className="mb-2 text-sm">{resource.title}</p>{resource.kind === "document" ? <DownloadButton documentId={resource.id} /> : <LinkButton href={resource.href} trailingIcon="next">{resource.action}</LinkButton>}</div>}
        {!resource && detail.hasLinkedWork && <p className="mb-3 text-sm">Linked work is unavailable to your account. Ask your counselor for help.</p>}
        {request?.status === "requested" && !detail.isStaff && <div className="mb-4"><OpenDocumentRequests requests={[request]} taskId={id} /></div>}
        {request?.status === "fulfilled" && <p className="mb-4 text-sm">The requested document has been uploaded.</p>}
        {task.status === "completed" ? <p>Complete.</p> : task.status === "submitted" ? <p>Submitted for review.</p> : detail.canComplete ? <TaskCompleteButton key={id} id={id} /> : <p className="text-sm">{task.owner_pending ? "Your counselor must resolve the owner before work can begin." : detail.isMine ? "Complete the linked work, then submit it here." : `Waiting on ${detail.ownerName}. You can follow progress here.`}</p>}
        {task.review_feedback && resource && <p className="my-3 whitespace-pre-wrap text-sm">Feedback: {task.review_feedback}</p>}
        {detail.submittedEssay && <details className="my-4"><summary className="cursor-pointer font-medium">Submitted essay — version {detail.submittedEssay.version_number}</summary><p className="mt-2 whitespace-pre-wrap">{detail.submittedEssay.body}</p></details>}
        {detail.submittedDocument && <div className="my-4"><p className="text-sm">Submitted document: {detail.submittedDocument.title}</p><DownloadButton documentId={detail.submittedDocument.id} /></div>}
        <TaskDeliverableActions id={id} status={task.status} mode={task.completion_mode} canAct={detail.isMine || detail.isStaff}
          canRetry={detail.canRetry} canReview={detail.canReview} blocked={task.dependency_blocked} attention={task.needs_attention}
          expected={task.submitted_version_id || task.submitted_document_id} />
        <div className="mt-4 border-t border-gray-100 pt-4"><LinkButton variant="outline" size="sm" icon="messages" href={`${messagePath}?task=${encodeURIComponent(id)}`}>Ask about this task</LinkButton></div>
      </CardContent></Card>
      {task.application_next_step_id && <p className="inset text-sm text-gray-700">This task follows the student’s next-step sharing choice. Completion does not confirm enrollment, payment, or delivery. Record the outcome in the decision and enrollment workspace.</p>}
      {task.follow_through_item_id && <p className="inset text-sm text-gray-700">This follow-up stays linked to its tracking item. Parent access follows the student’s sharing choice. Completing it does not confirm that the college received a material.</p>}
      {task.essay_feedback_id&&<p className="inset text-sm text-gray-700">This revision task preserves its source feedback and essay version. It is visible to the student and counseling team. Completing it does not resolve the comment or approve the essay.</p>}
      {detail.isStaff && !task.essay_feedback_id && !task.follow_through_item_id && !task.application_next_step_id && <Card><CardContent><TaskResourcePicker key={id} taskId={id} choices={choices}
        selected={task.related_entity_type && task.related_entity_id ? `${task.related_entity_type}:${task.related_entity_id}` : task.application_id ? `application:${task.application_id}` : ""} />{<TaskCompletionSettings id={id} mode={task.completion_mode} reviewer={task.reviewer_user_id} reviewers={reviewers} started={task.status !== "pending" || !!task.submitted_version_id || !!task.submitted_document_id} />}</CardContent></Card>}
    </div>
  </PageShell>;
}
