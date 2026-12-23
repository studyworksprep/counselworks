import { OfficialFacts } from "@/components/colleges/official-facts";
import { CdsFacts } from "@/components/colleges/cds-facts";
import { CollegeRankings } from "@/components/colleges/college-rankings";
import Link from "next/link";
import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";
import { buttonClasses } from "@/components/ui/button-styles";
import { Icon } from "@/components/ui/icon";
import { PageShell } from "@/components/layout/page-shell";
import { EmbeddedShell } from "@/components/layout/embedded-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ApplicationChecklistSummary } from "@/components/tasks/application-checklist-summary";
import { CollegeWorkspaceAction, ReviewCollegePromptsButton } from "./workspace-actions";
import { StartApplicationButton } from "./student-list-actions";
import { StageTrack } from "@/components/structure/stage-track";
import { applicationReviewPath } from "@/lib/applications/final-review";
import { followThroughPath } from "@/lib/applications/follow-through";
import { decisionWorkspacePath } from "@/lib/applications/decisions";
import type { CollegeWorkspaceData } from "@/lib/colleges/workspace";
import { PROMPT_COVERAGE_LABELS } from "@/lib/colleges/workspace";
import { promptSlot } from "@/lib/colleges/prompt-review";
import { essayPlanningPath } from "@/lib/essays/planning";
import { DECISION_LABELS, DECISION_TONES, ROUND_FULL_LABELS, STAGE_LABELS } from "@/lib/constants/applications";
import { StatusChip } from "@/components/ui/status-chip";
import { ESSAY_STATUS_BADGES, ESSAY_STATUS_LABELS, ESSAY_STATUS_PORTAL_LABELS } from "@/lib/constants/essays";
import { ENGAGEMENT_TYPE_LABELS, INTERVIEW_STATUS_LABELS, parseEngagementLog } from "@/lib/constants/engagement";
import { TASK_STATUS_LABELS, taskOwnerRoleLabel } from "@/lib/constants/tasks";
import { taskPath } from "@/lib/constants/task-links";
import { formatCalendarDate, formatDate, humanizeToken } from "@/lib/utils";
import { COLLEGE_LIST_CATEGORY_LABELS, COLLEGE_LIST_STATUS_LABELS } from "@/lib/constants/colleges";

const linkClass = "text-sm font-medium text-primary-700 underline underline-offset-2";

export function CollegeWorkspace({ data, children }: { data: CollegeWorkspaceData; children?: React.ReactNode }) {
  const { student, college, list, application, promptSet, essays, tasks, surface, canManage, canReviewPrompts } = data;
  const staff = surface === "staff";
  const parent = surface === "family";
  const listPath = staff ? `/students/${student.id}/colleges` : `/${surface}-colleges`;
  // For a student or a family this workspace is part of Applications.
  const backPath = staff ? listPath : `/${surface}-applications`;
  const visits = parseEngagementLog(list.engagement_log_json);
  const ready = essays.filter(e => ["approved", "final"].includes(e.status)).length;
  const essayHref = (id: string) => `${staff ? "/essays" : parent ? "/family-essays" : "/student-essays"}/${id}`;
  const essayStatus = (status: string) => (staff ? ESSAY_STATUS_LABELS : ESSAY_STATUS_PORTAL_LABELS)[status] ?? status;

  const Shell = staff ? EmbeddedShell : PageShell;
  const SectionHeading = staff ? "h3" : "h2";
  return <Shell title={college.name}
    description={`${student.first_name} ${student.last_name} · Fall ${student.graduation_year} entry · ${[college.city, college.state_region].filter(Boolean).join(", ")}`}
    actions={<div className="flex w-full flex-wrap items-center justify-between gap-3">{staff && <div><h2 className="text-xl font-semibold text-gray-900">{college.name}</h2><p className="mt-1 text-sm text-gray-500">Fall {student.graduation_year} entry</p></div>}<ArrowLink back href={backPath}>{surface === "student" ? "Back to My Applications" : parent ? "Back to Applications" : "Back to college list"}</ArrowLink></div>}>
    <div className="space-y-6" data-testid="college-workspace">
      <nav aria-label="College workspace sections" className="flex flex-wrap items-center gap-2">
        <LinkButton size="sm" variant="outline" icon="essayPlanning" href={`${essayPlanningPath(student.id,surface)}?college=${list.id}`}>Essay planning board</LinkButton>
        <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-gray-200 sm:block" />
        {([["application", "Application", "applications"], ["writing", "Writing requirements", "essays"], ["essays", parent ? "Shared essays" : "Essays", "documents"], ["tasks", "Tasks", "tasks"], ["visits", "Visits & interviews", "calendar"]] as const).map(([id, label, icon]) =>
          <a key={id} href={`#${id}`} className={buttonClasses({ variant: "ghost", size: "sm", className: "text-gray-700" })}><Icon name={icon} className="h-4 w-4 text-primary-600" />{label}</a>)}
      </nav>
      {surface === "student" && children}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader icon="applications"><SectionHeading id="application" className="font-semibold">Application</SectionHeading></CardHeader><CardContent>
          {application ? <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2"><Badge>{STAGE_LABELS[application.stage] ?? application.stage}</Badge>
              <span className="text-sm">{ROUND_FULL_LABELS[application.application_type] ?? application.application_type}</span></div>
            <StageTrack stage={application.stage} showLabel={false} className="max-w-xs" />
            <p className="text-sm">Deadline: {application.deadline_at ? formatCalendarDate(application.deadline_at) : "Not set"}
              {application.deadline_at && <span className="ml-2 text-gray-500">{application.deadline_source === "estimate" ? "Estimated — confirm with the school" : "Counselor-entered"}</span>}</p>
            {application.decision_result && <p className="flex items-center gap-2 text-sm">Decision: <StatusChip tone={DECISION_TONES[application.decision_result] ?? "neutral"}>{DECISION_LABELS[application.decision_result] ?? humanizeToken(application.decision_result)}</StatusChip></p>}
            <ApplicationChecklistSummary value={application.checklist_json} headingLevel={staff ? 4 : 3} />
            {staff && <ArrowLink icon="applications" href={`/applications/${application.id}`}>Manage application & checklist</ArrowLink>}
            {!staff && <nav aria-label="Application steps" className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
              <ArrowLink prefetch={false} icon="finalReview" href={applicationReviewPath(application.id, surface)}>Final review</ArrowLink>
              <ArrowLink prefetch={false} icon="followThrough" href={followThroughPath(application.id, surface)}>Follow-through</ArrowLink>
              <ArrowLink prefetch={false} icon="decisions" href={decisionWorkspacePath(application.id, surface)}>Decision</ArrowLink>
            </nav>}
          </div> : <div className="space-y-3">
            <p className="text-sm text-gray-600">Researching this college. An application has not been started.</p>
            {canManage ? <CollegeWorkspaceAction collegeId={list.id} kind="application" label="Start application" />
              : surface === "student" && list.status !== "removed"
                ? <StartApplicationButton studentCollegeId={list.id} collegeName={college.name} round={list.round_type ?? null} />
                : <p className="text-sm text-gray-500">The counselor can start the application when the student is ready.</p>}
          </div>}
        </CardContent></Card>
        <Card><CardHeader icon="colleges"><SectionHeading className="font-semibold">At a glance</SectionHeading></CardHeader><CardContent>
          <dl className="space-y-2 text-sm">
            <div><dt className="inline text-gray-500">College list: </dt><dd className="inline">{COLLEGE_LIST_CATEGORY_LABELS[list.category] ?? humanizeToken(list.category)} · {COLLEGE_LIST_STATUS_LABELS[list.status] ?? humanizeToken(list.status)}</dd></div>
            {list.intended_major && <div><dt className="inline text-gray-500">Intended major: </dt><dd className="inline">{list.intended_major}</dd></div>}
            <div><dt className="inline text-gray-500">{parent ? "Shared essays: " : "Writing: "}</dt><dd className="inline">{parent ? essays.length : `${ready} of ${essays.length} approved or final`}</dd></div>
            <div><dt className="inline text-gray-500">Open tasks: </dt><dd className="inline">{tasks.filter(t => !["completed", "cancelled"].includes(t.status)).length}</dd></div>
          </dl>
          {parent && <p className="mt-3 text-sm text-gray-500">Student-private drafts and counselor-private work are not included. Only essays explicitly shared with family appear here.</p>}
          {college.website_url?.startsWith("https://") && <ArrowLink external icon="colleges" href={college.website_url} className="mt-4">College website</ArrowLink>}
        </CardContent></Card>
      </div>

      <Card><CardHeader icon="essayPlanning"><SectionHeading id="writing" className="font-semibold">Writing requirements · Fall {student.graduation_year}</SectionHeading></CardHeader><CardContent>
        <div className="space-y-4">
          <p className="text-sm text-gray-500">Entry year is based on the student’s graduation year. Review gap-year plans, application route, intended program, honors, and scholarships with the counselor.</p>
          {!promptSet ? <p className="text-sm text-warning-800">No verified library coverage for this college and entry year. This does not mean no essays are required. Check the official application with your counselor.</p> : <>
            <p className="text-sm font-medium">{PROMPT_COVERAGE_LABELS[promptSet.coverage]}</p>
            {promptSet.notes && <p className="text-sm text-gray-600">{promptSet.notes}</p>}
            <p className="flex flex-wrap items-center gap-x-2 text-sm"><ArrowLink external href={promptSet.source_url}>Official admissions source</ArrowLink>{promptSet.verified_on && <span className="text-gray-500">Checked {promptSet.verified_on}</span>}</p>
            {canReviewPrompts && <ReviewCollegePromptsButton sourceId={promptSet.id} entryYear={promptSet.entry_year} />}
            {promptSet.coverage === "no_supplement" && <p className="text-sm text-gray-600">The general supplement is not required. A personal statement or program-specific materials may still apply.</p>}
            {canManage && promptSet.coverage === "verified" && promptSet.college_library_prompts.some(p => p.requirement === "required") &&
              <CollegeWorkspaceAction collegeId={list.id} kind="required" label="Assign required prompts" />}
            {[...promptSet.college_library_prompts].sort((a, b) => a.sort_order - b.sort_order).map(prompt => {
              const draft = essays.find(e => e.library_prompt_id === prompt.id || (prompt.prompt_key && e.library_prompt_slot === promptSlot(promptSet.scorecard_id, promptSet.entry_year, prompt.prompt_key)));
              return <details key={prompt.id} className="panel p-4">
                <summary className="cursor-pointer text-sm font-medium">{prompt.title} · {prompt.requirement}
                  {prompt.word_limit && ` · ${prompt.word_limit} words`}{prompt.character_limit && ` · ${prompt.character_limit} characters`}</summary>
                <p className="mt-3 whitespace-pre-wrap text-sm text-gray-700">{prompt.prompt_text}</p>
                <p className="mt-2 text-xs text-gray-500">{prompt.text_kind === "summary" ? "Summary — check the official wording before writing." : "Official prompt wording."}</p>
                {draft && draft.library_prompt_id !== prompt.id && <p className="mt-2 text-xs text-warning-800">This draft keeps its original prompt and limits. Review the current requirements before submitting.</p>}
                {draft ? <div className="mt-3 flex flex-wrap items-center gap-3"><Badge variant={ESSAY_STATUS_BADGES[draft.status] ?? "default"}>{essayStatus(draft.status)}</Badge><ArrowLink prefetch={false} icon="essays" href={essayHref(draft.id)}>{parent ? "Read shared essay" : "Open draft"}</ArrowLink></div>
                  : canManage && promptSet.coverage !== "needs_review" ? <div className="mt-3 space-y-2">
                    {prompt.requirement !== "required" && <p className="text-xs text-gray-500">Assign only after reviewing whether this response applies to the student’s route or program.</p>}
                    <CollegeWorkspaceAction collegeId={list.id} kind="prompt" promptId={prompt.id} label={`Assign ${prompt.requirement} response`} />
                  </div> : !parent && <p className="mt-3 text-xs text-gray-500">{promptSet.coverage !== "needs_review" ? "Not assigned. Review with your counselor." : "Awaiting verification; no automatic assignment."}</p>}
              </details>;
            })}
          </>}
        </div>
      </CardContent></Card>

      <Card><CardHeader icon="essays"><SectionHeading id="essays" className="font-semibold">{parent ? "Shared essays" : "Essays"}</SectionHeading></CardHeader><CardContent>
        {essays.length ? <ul className="divide-y divide-gray-100">{essays.map(essay => <li key={essay.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><Link prefetch={false} href={essayHref(essay.id)} className={linkClass}>{essay.title || "Untitled essay"}</Link><p className="mt-1 text-xs text-gray-500">Version {essay.current_version_number} · Updated {formatDate(essay.updated_at)}</p></div>
          <Badge variant={ESSAY_STATUS_BADGES[essay.status] ?? "default"}>{essayStatus(essay.status)}</Badge>
        </li>)}</ul> : <p className="text-sm text-gray-500">{parent ? "No essays have been shared with your family for this college." : "No essays assigned for this college yet. Review the requirements above."}</p>}
        {canManage && <LinkButton size="sm" variant="outline" icon="add" href={`/students/${student.id}/essays`} className="mt-4">Create or link another essay</LinkButton>}
      </CardContent></Card>

      <Card><CardHeader icon="tasks"><SectionHeading id="tasks" className="font-semibold">Tasks</SectionHeading></CardHeader><CardContent>
        <p className="mb-3 text-sm text-gray-500">Work linked to this application, its essays, and its college-specific plans.</p>
        {tasks.length ? <ul className="divide-y divide-gray-100">{tasks.map(task => <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><Link href={taskPath(task.id, surface)} className={linkClass}>{task.title}</Link><p className="mt-1 text-xs text-gray-500">{taskOwnerRoleLabel(task.owner_role)}{(task.due_on || task.due_at) && ` · Due ${formatDate((task.due_on || task.due_at)!)}`}</p></div>
          <span className="text-sm text-gray-600">{TASK_STATUS_LABELS[task.status] ?? task.status}</span>
        </li>)}</ul> : <p className="text-sm text-gray-500">No visible tasks linked to this college yet.</p>}
        {staff && <ArrowLink icon="tasks" href={`/students/${student.id}/tasks`} className="mt-4">Manage student tasks</ArrowLink>}
      </CardContent></Card>

      <Card><CardHeader icon="calendar"><SectionHeading id="visits" className="font-semibold">Visits & interviews</SectionHeading></CardHeader><CardContent>
        {list.interview_status && <p className="mb-3 text-sm">Interview: {INTERVIEW_STATUS_LABELS[list.interview_status] ?? list.interview_status}{list.interview_at && ` · ${formatDate(list.interview_at)}`}</p>}
        {visits.length ? <ul className="space-y-3">{visits.map((visit, i) => <li key={i} className="text-sm">
          {ENGAGEMENT_TYPE_LABELS[visit.type] ?? visit.type}{visit.date && ` · ${formatDate(visit.date)}`}
          {/* The current portal exposes engagement dates/types, not staff notes. */}
          {staff && visit.note && <p className="mt-1 whitespace-pre-wrap text-gray-600">{visit.note}</p>}
        </li>)}</ul> : <p className="text-sm text-gray-500">No visits logged yet.</p>}
        {canManage && <ArrowLink icon="colleges" href={listPath} className="mt-4">Record visits or update the college list</ArrowLink>}
      </CardContent></Card>
      <OfficialFacts facts={data.officialFacts} compact />
      <CdsFacts unitId={college.scorecard_id} compact />
      <CollegeRankings unitId={college.scorecard_id} links={data.rankingLinks} compact />
    </div>
  </Shell>;
}
