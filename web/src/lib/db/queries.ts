import { interviewProgress } from "@/lib/interview/progress";
import { aboutLabel, conversationStudents, joinNames, type ConversationRow } from "../messages/threads";
import { loadMessageOptions, type FamilyMessageOptions } from "../messages/family-subjects";
import type { SeasonApplication } from "../applications/season";
import { canPolishMeetingSummary } from "../auth/meeting-summary";
import { requireEssayAiAccess } from "../auth/essay-ai";
import { hiddenCoachingTaskIds } from "../auth/essay-coaching";
import { validateCoaching, type CoachingWorkspace } from "../ai/essay-coaching";
import { requireEssayWriteAccess } from "../auth/essays";
import { contextKey, contextReferenceSchema } from "../ai/student-context";
import { essayCitation, essaySourceSchema, selectEssaySources, validateEssayAssistance, type EssayAiWorkspace, type EssayAiRequest, type EssayProvenance } from "../ai/essay-context";
import { fitPreferences } from "../interview/fit";
import { listProfile } from "../interview/list-profile";
import { BOUNDARY_QUESTION_KEYS, boundaryTopics, essayBoundaries, type EssayBoundary } from "../interview/boundaries";
import { publishedFacts, sourceReviewRows } from "../colleges/official/catalog";
import { campuses } from "../colleges/official/manifest";
import {
  addPublishedDiscoveries, checkColumns, discoveryReviewRows, type DiscoveryPublication,
} from "../colleges/discovery/evidence";
import { discoverySummary, effectiveLimit, type DiscoveryConfig, type DiscoveryRun, type PendingRequest } from "../colleges/discovery/schedule";
import { publicUrl, rankingUrl } from "../colleges/discovery/pages";
import type { PageDiagnostic } from "../colleges/discovery/diagnostics";
import { rankingLinks, rankingReviewRows, type RankingPublication } from "../colleges/rankings/observations";
import { discoveryCampuses, eligibleCampuses } from "../colleges/discovery/targets";
import { canManageCollegeDiscovery, canReviewCollegeSources } from "../auth/authorize";
import { scoreCollegeWithListProfile, selectRecommendations } from "../colleges/list-fit";
import { inAdmitRateRange, type BalanceFocus } from "../colleges/list-guidance";
import { similarColleges } from "../colleges/similar";
import { buildCollegePlan } from "../colleges/plan";
import { catalogPage, readCollegeCatalog } from "../colleges/catalog";
import { searchColleges } from "../colleges/catalog-search";
import { matchesFilters, type StudentFilters } from "../colleges/student-filters";
import { canDecideCollegeSuggestions, hasFinishedListStage, requireOwnStudent } from "../auth/college-suggestions";
import { LIST_STAGE_KEYS } from "../notifications/interview-milestones";
import { scoreCollegeWithInterview } from "../colleges/recommendation";
import { canRecoverTaskWorkflow } from "../auth/task-recovery";
import { requireEssayReadAccess } from "../auth/essays";
import { outlineContentSchema, outlineContextSchema, outlineContextCurrent, outlineFamilyReady, type EssayDraftingData, type EssayOutline } from "../essays/drafting";
import { requireInterviewAccess, canCounselInterview } from "../auth/interview";
import { requireStudentAiAccess } from "../auth/student-ai";
import { selectStudentContext, readAssistanceResult, type StudentAiContext, type AssistanceRequest } from "../ai/student-context";
import { answerIsOutdated, familyVisibleEntries, questionsFor, type InterviewWorkspace, type InterviewAnswer, type BankEntry, type InterviewFollowup } from "../interview/template";
import { visibleStrategySections, type StrategySection } from "../interview/strategy";
import { familyPlanVisible, planningRows, planningSignals, type EssayPlanningBoardData, type PlanningEntry, type PlanningEssay, type PlanningSchoolSource, type EssayPlan } from "../essays/planning";
import { resolveWordLimit } from "../constants/essays";
import {createHash} from "node:crypto";
import {resolveOwnerFromChoices, taskOwnerChoices} from "../auth/task-owner";
import {requireCollegeWorkspaceAccess, requireStudentAccess, type ActorContext} from "../auth/authorize";
import type { CollegeWorkspaceData } from "../colleges/workspace";
import { effectivePromptSets } from "../colleges/prompt-review";
import { z } from "zod";
import {dateOnly,offsetDate,planEditSchema,type PlanInput,type PlanPreview,type PreviewStep,type PlanSnapshot} from "../workflows/plan";
import { calendarDayBounds, workflowWeekBounds } from "../tasks/due-date";
import { TASK_OPEN_STATUSES } from "@/lib/constants/tasks";
import { canSimplyComplete } from "../constants/tasks";
import { requireTaskReadAccess, requireTaskResourceAccess } from "../auth/task-access";
import { AuthorizationError, canMaintainCollegePrompts, requireStaff, taskMutationAllowed } from "../auth/authorize";
import {
  proposalAccessAllowed,
  requireProposalAccess,
  type AuthorizedProposal,
} from "../auth/authorize";
import {
  PROPOSAL_STATUSES,
  type ProposalDisplayStatus,
} from "../constants/proposals";
import {
  parentFullName,
  studentFullName,
  toProposalView,
  unwrapLinkedAgreement,
  type ProposalRow,
  type ProposalView,
} from "../proposals/row";
import { proposalDisplayStatus } from "../proposals/status";
import { taskTransitionAllowed } from "../constants/tasks";
import { TASK_RESOURCE_KINDS, taskPath, taskSurface, type TaskResourceKind, type TaskResourceLink } from "../constants/task-links";
import { cache } from "react";
import { generateSlots, type BusyInterval, type Slot } from "@/lib/booking/slots";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getDb } from "./client";
import { agreementInstallmentsAfterExecution } from "../billing/invoices";
import {
  classifyAdmissionOdds,
  computeListBalance,
} from "../colleges/recommendation";
import { parseChecklist } from "../constants/applications";
import type { CatalogReviewConfig } from "../constants/catalog-review";
import type { TaskCadence } from "../constants/tasks";
import {
  anonymizeOutcomes,
  gpaForPlot,
  portalHistoryVisible,
  type OutcomePoint,
} from "../colleges/scattergram";
import {
  addDays,
  describeRecurrence,
  firmTodayIso,
  formatIsoDate,
  nextOccurrenceOn,
  parseIsoDate,
} from "../tasks/recurrence";
import { pickTuitionEstimate } from "../constants/aid";
import {
  resolveUserAndFirm,
  getAssignedStudentIds,
  isStaffRole,
  isPlaceholderUser,
  STAFF_ROLE_LIST,
} from "../auth/resolve";
import { resolveStudentRelationship } from "../auth/authorize";
import {
  invoiceBalanceCents,
  summarizeReceivables,
  type ReceivableInvoice,
  type ReceivablesSummary,
} from "../billing/aging";

/**
 * Surfaces Supabase errors loudly during development so a missing column or
 * RLS issue doesn't quietly return an empty array (which then looks like a
 * data problem on the page). In production we still log + degrade so the
 * page renders.
 */
function assertNoQueryError(error: unknown, queryName: string): void {
  if (!error) return;
  console.error(`[db:${queryName}]`, error);
  if (process.env.NODE_ENV !== "production") {
    const msg =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error);
    throw new Error(`Query "${queryName}" failed: ${msg}`);
  }
}

/**
 * Calls a read-only database function with GET. The API gateway retries a GET
 * when the connection it reused was dropped, but never a POST (the rpc
 * default), so a page that only reads would otherwise fail now and then.
 * Arguments go in the URL: pass ids and flags only, never personal text.
 */
const READ_ONLY = { get: true } as const;

/**
 * Pages replace these failures with a generic message, so record the cause
 * first. `details` can quote row data (student writing), so it is logged only
 * for connection failures, which carry no database error code.
 */
function logQueryErrors(
  queryName: string,
  results: Record<string, { error: { code?: string; message: string; details?: string } | null }>,
): void {
  for (const [call, { error }] of Object.entries(results)) {
    if (!error) continue;
    const cause = error.code
      ? { code: error.code, message: error.message }
      : { message: error.message, details: error.details };
    console.error(`[db:${queryName}:${call}]`, cause);
  }
}

// ---------------------------------------------------------------------------
// Dashboard stats
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Upcoming meetings: small role-scoped list for the dashboard sidebar.
// ---------------------------------------------------------------------------
export async function getUpcomingMeetingsForUser(limit = 5) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();
  let query = db
    .from("meetings")
    .select("id, title, scheduled_start_at, student_id")
    .eq("firm_id", ctx.firmId)
    .gte("scheduled_start_at", new Date().toISOString())
    .order("scheduled_start_at", { ascending: true })
    .limit(limit);
  if (scopedIds !== null) {
    query = query.in("student_id", scopedIds);
  }

  const { data, error } = await query;
  assertNoQueryError(error, "getUpcomingMeetingsForUser");
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Student portal: dashboard data for the logged-in student
// ---------------------------------------------------------------------------

export async function getStudentPortalData() {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();
  const hiddenCoachTasks=await hiddenCoachingTaskIds(db,ctx);


  // Find the student record linked to this user
  const { data: student } = await db
    .from("students")
    .select("id, first_name, last_name, graduation_year, school_name, status")
    .eq("firm_id", ctx.firmId)
    .eq("user_id", ctx.dbUserId)
    .single();

  if (!student) return null;

  const now = new Date().toISOString();
  const thirtyDays = new Date();
  thirtyDays.setDate(thirtyDays.getDate() + 30);

  const [tasks, overdueTasks, applications, upcomingMeetings, waitingTasks] =
    await Promise.all([
      coachingTaskScope(db
        .from("tasks")
        .select("id, title, status, priority, due_at, due_on, due_timezone", { count: "exact" }),hiddenCoachTasks)
        .eq("firm_id", ctx.firmId).eq("owner_pending", false).is("archived_at", null)
        .eq("student_id", student.id).eq("assigned_user_id", ctx.dbUserId)
        .in("status", TASK_OPEN_STATUSES)
        .in("visibility_scope", ["student", "family", "firm"])
        .order("due_at", { ascending: true, nullsFirst: false })
        .limit(10),
      coachingTaskScope(db
        .from("tasks")
        .select("id", { count: "exact", head: true }),hiddenCoachTasks)
        .eq("firm_id", ctx.firmId).eq("owner_pending", false).is("archived_at", null)
        .eq("student_id", student.id).eq("assigned_user_id", ctx.dbUserId)
        .in("status", TASK_OPEN_STATUSES)
        .in("visibility_scope", ["student", "family", "firm"])
        .lt("due_at", now),
      db
        .from("applications")
        .select(
          "id, student_college_id, application_type, stage, deadline_at, college:college_id(name)"
        )
        .eq("firm_id", ctx.firmId)
        .eq("student_id", student.id)
        .order("deadline_at", { ascending: true, nullsFirst: false })
        .limit(20),
      db
        .from("meetings")
        .select(
          "id, title, scheduled_start_at, location_text, meeting_attendees(users:user_id(first_name, last_name))", { count: "exact" }
        )
        .eq("firm_id", ctx.firmId)
        .eq("student_id", student.id)
        .gte("scheduled_start_at", now)
        .order("scheduled_start_at", { ascending: true })
        .limit(5),
      coachingTaskScope(db.from("tasks").select("id, title, status, due_at, due_on, owner_role", { count: "exact" }),hiddenCoachTasks)
        .eq("firm_id", ctx.firmId).eq("student_id", student.id)
        .eq("owner_pending", false).is("archived_at", null)
        .in("visibility_scope", ["student", "family", "firm"]).in("status", TASK_OPEN_STATUSES)
        .or(`assigned_user_id.is.null,assigned_user_id.neq.${ctx.dbUserId}`)
        .order("due_at", { ascending: true, nullsFirst: false }).limit(10),
    ]);

  const schools = await db.from("student_colleges").select("id", { count: "exact", head: true })
    .eq("firm_id", ctx.firmId).eq("student_id", student.id).neq("status", "removed");
  const activeApplications = await db.from("applications").select("id", { count: "exact", head: true })
    .eq("firm_id", ctx.firmId).eq("student_id", student.id).neq("stage", "decision_received").neq("stage", "withdrawn");
  for (const result of [tasks, overdueTasks, applications, upcomingMeetings, waitingTasks, schools, activeApplications]) {
    if (result.error) throw new Error("Unable to load dashboard totals");
  }
  return {
    totalMeetings: upcomingMeetings.count ?? 0,
    activeApplicationCount: activeApplications.count ?? 0,
    totalSchools: schools.count ?? 0,
    student,
    tasks: tasks.data ?? [],
    totalTasks: tasks.count ?? 0,
    waitingTasks: waitingTasks.data ?? [],
    totalWaitingTasks: waitingTasks.count ?? 0,
    overdueTasks: overdueTasks.count ?? 0,
    applications: applications.data ?? [],
    upcomingMeetings: upcomingMeetings.data ?? [],
  };
}

/**
 * Helper: resolve current user to their linked student record.
 * Returns { ctx, studentId } or null if no student is linked.
 */
async function resolveStudentForPortal() {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();
  const { data: student } = await db
    .from("students")
    .select("id")
    .eq("firm_id", ctx.firmId)
    .eq("user_id", ctx.dbUserId)
    .single();

  if (!student) return null;
  return { ctx, studentId: student.id, db };
}

export async function getStudentTasks(filters?: {
  status?: string;
}) {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];

  const { ctx, studentId, db } = resolved;
  const hiddenCoachTasks=await hiddenCoachingTaskIds(db,ctx);

  let query = coachingTaskScope(db
    .from("tasks")
    .select(
      `id, title, description, task_type, status, completion_mode, dependency_blocked, needs_attention, priority, visibility_scope,
       due_at, due_on, due_timezone, completed_at, created_at, assigned_user_id, owner_role`
    ),hiddenCoachTasks)
    .eq("firm_id", ctx.firmId).eq("owner_pending", false).is("archived_at", null)
    .eq("student_id", studentId)
    .in("visibility_scope", ["student", "family", "firm"])
    .is("archived_at", null)
    .order("due_at", { ascending: true, nullsFirst: false });

  if (filters?.status) {
    query = query.eq("status", filters.status);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Failed to fetch student tasks:", error);
    return [];
  }
  return (data ?? []).map(task => ({ ...task, isMine: task.assigned_user_id === ctx.dbUserId, canComplete: task.assigned_user_id === ctx.dbUserId && task.task_type !== "review" && canSimplyComplete(task) }));
}

export async function getStudentApplications() {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];

  const { ctx, studentId, db } = resolved;
  const { data, error } = await db
    .from("applications")
    .select(
      `id, student_college_id, checklist_json, stage, application_type, deadline_at, submitted_at, decision_result,
       colleges(id, name)`
    )
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .order("deadline_at", { ascending: true, nullsFirst: false });

  if (error) {
    console.error("Failed to fetch student applications:", error);
    return [];
  }

  return (data ?? []).map((a) => {
    const college = (a as Record<string, unknown>).colleges as
      | { id: string; name: string }
      | { id: string; name: string }[]
      | null;
    return {
      ...a,
      college_name: college
        ? Array.isArray(college)
          ? college[0]?.name ?? "Unknown"
          : college.name
        : "Unknown",
    };
  });
}

export async function getStudentEssays() {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];

  const { ctx, studentId, db } = resolved;
  const { data, error } = await db
    .from("essay_drafts")
    .select(
      `id, title, essay_type, status, prompt_text, body, word_count_target,
       word_count_limit, character_count_limit, student_college_id,
       current_version_number, visibility_scope, created_at, updated_at`
    )
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .in("visibility_scope", ["student", "family", "firm"])
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("Failed to fetch student essays:", error);
    return [];
  }
  const essays = data ?? [];
  if (essays.length === 0) return [];

  // The list says what each essay is for and whether a counselor comment is
  // waiting. Both lookups stay inside the student's own firm and essays.
  const essayIds = essays.map((essay) => essay.id);
  const [colleges, feedback] = await Promise.all([
    db
      .from("student_colleges")
      .select("id, colleges(name)")
      .eq("firm_id", ctx.firmId)
      .eq("student_id", studentId),
    db
      .from("essay_feedback")
      .select("id, essay_draft_id, author_user_id, ai_source_refs, parent_feedback_id, created_at")
      .eq("firm_id", ctx.firmId)
      .in("essay_draft_id", essayIds)
      .is("resolved_at", null)
      .order("created_at", { ascending: true }),
  ]);
  const collegeNames = new Map<string, string>();
  for (const row of colleges.data ?? []) {
    const college = (Array.isArray(row.colleges) ? row.colleges[0] : row.colleges) as
      | { name: string }
      | null;
    if (college?.name) collegeNames.set(row.id, college.name);
  }
  // Count open threads that are waiting on the student: the latest message
  // (the comment or its newest reply) came from someone else. AI-cited
  // feedback can be hidden from the student while its sources are unavailable
  // (getEssayFeedback), so it is left out rather than promising a comment the
  // essay page may not show.
  const threads = new Map<string, { essayId: string; lastAuthor: string }>();
  for (const row of feedback.data ?? []) {
    if (Array.isArray(row.ai_source_refs) && row.ai_source_refs.length > 0) continue;
    const threadId = row.parent_feedback_id ?? row.id;
    const thread = threads.get(threadId);
    if (thread) thread.lastAuthor = row.author_user_id;
    else if (!row.parent_feedback_id) threads.set(threadId, { essayId: row.essay_draft_id, lastAuthor: row.author_user_id });
  }
  const openComments = new Map<string, number>();
  for (const thread of threads.values()) {
    if (thread.lastAuthor === ctx.dbUserId) continue;
    openComments.set(thread.essayId, (openComments.get(thread.essayId) ?? 0) + 1);
  }
  return essays.map((essay) => ({
    ...essay,
    college_name: essay.student_college_id
      ? collegeNames.get(essay.student_college_id) ?? null
      : null,
    open_comment_count: openComments.get(essay.id) ?? 0,
  }));
}

export async function getStudentDocuments() {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];

  const { ctx, studentId, db } = resolved;
  const { data, error } = await db
    .from("documents")
    .select(
      `id, title, category, mime_type, file_size_bytes,
       visibility_scope, created_at,
       uploaded_by_user_id, uploader:uploaded_by_user_id(first_name, last_name)`
    )
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .in("visibility_scope", ["student", "family", "firm"])
    .is("archived_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Failed to fetch student documents:", error);
    return [];
  }
  return data ?? [];
}

/**
 * One portal conversation row per thread: the other people in it (never the
 * viewer), the latest message and how many the viewer has not read.
 */
function toPortalConversations(
  rows: { id: string }[],
  viewerId: string
): ConversationRow[] {
  return rows.map((c) => {
    const participants = (
      (c as Record<string, unknown>).conversation_participants as Array<{
        user_id: string;
        users: { first_name: string; last_name: string };
      }>
    ) ?? [];
    const messages = (
      (c as Record<string, unknown>).messages as Array<{
        id: string;
        body: string;
        sent_at: string;
        sender_user_id: string;
        message_reads: Array<{ user_id: string }> | null;
        sender: { first_name: string; last_name: string };
      }>
    ) ?? [];

    const latest = messages.length > 0
      ? messages.reduce((newest, m) =>
          m.sent_at > newest.sent_at ? m : newest
        )
      : null;

    return {
      id: c.id,
      subject: null,
      people: participants
        .filter((p) => p.user_id !== viewerId)
        .map((p) => `${p.users.first_name} ${p.users.last_name}`),
      latest: latest
        ? {
            body: latest.body,
            senderName: latest.sender.first_name,
            isMine: latest.sender_user_id === viewerId,
            sentAt: latest.sent_at,
          }
        : null,
      unreadCount: messages.filter(
        (m) =>
          m.sender_user_id !== viewerId &&
          !(m.message_reads ?? []).some((r) => r.user_id === viewerId)
      ).length,
    };
  });
}

export async function getStudentConversations() {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];

  const { ctx, db } = resolved;
  // Participant-scoped: portal users only see conversations they are in.
  const { data, error } = await db
    .from("conversations")
    .select(
      `id, conversation_type, visibility_scope, created_at, updated_at,
       my_participation:conversation_participants!inner(user_id),
       conversation_participants(
         user_id,
         users:user_id(first_name, last_name)
       ),
       messages(id, body, sent_at, sender_user_id,
         message_reads(user_id),
         sender:sender_user_id(first_name, last_name)
       )`
    )
    .eq("firm_id", ctx.firmId)
    .eq("my_participation.user_id", ctx.dbUserId)
    .in("visibility_scope", ["student", "family", "firm"])
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("Failed to fetch student conversations:", error);
    return [];
  }

  return toPortalConversations(data ?? [], ctx.dbUserId);
}

// ---------------------------------------------------------------------------
// Family (parent) portal queries
// ---------------------------------------------------------------------------

async function resolveParentForPortal() {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();

  const { data: membership } = await db
    .from("family_members")
    .select("family_id")
    .eq("firm_id", ctx.firmId)
    .eq("user_id", ctx.dbUserId)
    .limit(1)
    .single();

  if (!membership) return null;

  const { data: students } = await db
    .from("students")
    .select("id, first_name, last_name, graduation_year, school_name, status")
    .eq("firm_id", ctx.firmId)
    .eq("family_id", membership.family_id)
    .eq("status", "active")
    .order("graduation_year", { ascending: true });

  const studentList = students ?? [];
  return {
    ctx,
    familyId: membership.family_id,
    students: studentList,
    studentIds: studentList.map((s) => s.id),
    db,
  };
}

export async function getParentDashboardData() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return null;

  const { ctx, students, studentIds, db } = resolved;
  if (studentIds.length === 0) {
    return { students, tasks: [], upcomingMeetings: [] };
  }

  const now = new Date().toISOString();

  // Applications and per-child progress come from getFamilyProgressData;
  // the parent's own work and its counts from getParentTasks.
  const [tasks, upcomingMeetings] = await Promise.all([
    db
      .from("tasks")
      .select("id, title, status, priority, due_at, due_on, due_timezone, student_id, students(first_name)")
      .eq("firm_id", ctx.firmId).eq("owner_pending", false).is("archived_at", null)
      .in("student_id", studentIds)
      .in("status", TASK_OPEN_STATUSES)
      .in("visibility_scope", ["family", "firm"])
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(15),
    // Family-visible meetings only (PORTAL_FAMILY_SCOPES in auth/authorize):
    // a staff-only or student-only meeting never reaches the parent portal.
    // Reads past the five the dashboard lists so each child's card can
    // still find that child's next meeting.
    db
      .from("meetings")
      .select(
        "id, title, scheduled_start_at, location_text, student_id, students(first_name), meeting_attendees(users:user_id(first_name, last_name))"
      )
      .eq("firm_id", ctx.firmId)
      .in("student_id", studentIds)
      .in("visibility_scope", ["family", "firm"])
      .gte("scheduled_start_at", now)
      .order("scheduled_start_at", { ascending: true })
      .limit(20),
  ]);

  for (const result of [tasks, upcomingMeetings]) {
    if (result.error) throw new Error("Unable to load family dashboard totals");
  }
  return {
    students,
    tasks: tasks.data ?? [],
    upcomingMeetings: upcomingMeetings.data ?? [],
  };
}

export async function getParentTasks() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];

  const { ctx, studentIds, db } = resolved;
  if (studentIds.length === 0) return [];

  const { data, error } = await db
    .from("tasks")
    .select(
      `id, title, description, task_type, status, completion_mode, dependency_blocked, needs_attention, priority, due_at, due_on, due_timezone, completed_at,
       student_id, assigned_user_id, owner_role, students(first_name, last_name)`
    )
    .eq("firm_id", ctx.firmId).eq("owner_pending", false).is("archived_at", null)
    .in("student_id", studentIds)
    .in("visibility_scope", ["family", "firm"])
    .is("archived_at", null)
    .order("due_at", { ascending: true, nullsFirst: false });

  if (error) {
    console.error("Failed to fetch parent tasks:", error);
    return [];
  }
  return (data ?? []).map(task => ({ ...task, isMine: task.assigned_user_id === ctx.dbUserId, canComplete: task.assigned_user_id === ctx.dbUserId && task.task_type !== "review" && canSimplyComplete(task) }));
}

export async function getParentApplications() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];

  const { ctx, studentIds, db } = resolved;
  if (studentIds.length === 0) return [];

  const { data, error } = await db
    .from("applications")
    .select(
      `id, student_college_id, checklist_json, stage, application_type, deadline_at, submitted_at, decision_result,
       student_id, students(first_name, last_name),
       colleges(id, name)`
    )
    .eq("firm_id", ctx.firmId)
    .in("student_id", studentIds)
    .order("deadline_at", { ascending: true, nullsFirst: false });

  if (error) {
    console.error("Failed to fetch parent applications:", error);
    return [];
  }

  return (data ?? []).map((a) => {
    const student = (a as Record<string, unknown>).students as
      | { first_name: string; last_name: string }
      | { first_name: string; last_name: string }[]
      | null;
    const college = (a as Record<string, unknown>).colleges as
      | { id: string; name: string }
      | { id: string; name: string }[]
      | null;
    return {
      ...a,
      student_name: student
        ? Array.isArray(student)
          ? `${student[0]?.first_name} ${student[0]?.last_name}`
          : `${student.first_name} ${student.last_name}`
        : "Unknown",
      college_name: college
        ? Array.isArray(college)
          ? college[0]?.name ?? "Unknown"
          : college.name
        : "Unknown",
    };
  });
}

export async function getParentDocuments() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];

  const { ctx, familyId, studentIds, db } = resolved;

  let query = db
    .from("documents")
    .select(
      `id, title, category, mime_type, file_size_bytes,
       visibility_scope, created_at, student_id,
       students(first_name, last_name),
       uploaded_by_user_id, uploader:uploaded_by_user_id(first_name, last_name)`
    )
    .eq("firm_id", ctx.firmId)
    .in("visibility_scope", ["family", "firm"])
    .is("archived_at", null)
    .order("created_at", { ascending: false });

  if (studentIds.length > 0) {
    query = query.or(
      `family_id.eq.${familyId},student_id.in.(${studentIds.join(",")})`
    );
  } else {
    query = query.eq("family_id", familyId);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Failed to fetch parent documents:", error);
    return [];
  }
  return data ?? [];
}

export async function getParentConversations() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];

  const { ctx, students, db } = resolved;

  // Participant-scoped: portal users only see conversations they are in.
  const { data, error } = await db
    .from("conversations")
    .select(
      `id, family_id, conversation_type, visibility_scope, created_at, updated_at,
       conversation_students(students(first_name, last_name)),
       my_participation:conversation_participants!inner(user_id),
       conversation_participants(
         user_id,
         users:user_id(first_name, last_name)
       ),
       messages(id, body, sent_at, sender_user_id,
         message_reads(user_id),
         sender:sender_user_id(first_name, last_name)
       )`
    )
    .eq("firm_id", ctx.firmId)
    .eq("my_participation.user_id", ctx.dbUserId)
    .in("visibility_scope", ["family", "firm"])
    .order("updated_at", { ascending: false });
  if (error) {
    console.error("Failed to fetch parent conversations:", error);
    return [];
  }

  const rows = toPortalConversations(data ?? [], ctx.dbUserId);
  if (students.length < 2) return rows;
  // Conversations from before migration 00085 carry no family_id. A parent's
  // were filed under one child without asking, so they get no label rather
  // than a wrong one.
  return rows.map((row, i) => ({
    ...row,
    about: data[i].family_id
      ? aboutLabel(conversationStudents(data[i].conversation_students).map((s) => s.first_name))
      : null,
  }));
}

/** The parent's children and their counselors, for starting a conversation. */
export async function getFamilyMessageOptions(): Promise<FamilyMessageOptions> {
  const resolved = await resolveParentForPortal();
  if (!resolved) return { children: [], fallback: null };
  return loadMessageOptions(resolved.db, resolved.ctx.firmId, resolved.students);
}

// ---------------------------------------------------------------------------
// Student portal: college list
// ---------------------------------------------------------------------------

export type PrivateCollegeNote = { college_id: string; note: string; updated_at: string };
type CollegeSummary = { id: string; name: string; city: string | null; state_region: string | null; website_url: string | null };
export type SavedCollege = PrivateCollegeNote & {
  private_interest: number | null;
  open_questions: string;
  /** The student's own place for a listed college (migration 00079). */
  list_position: number | null;
  college: CollegeSummary & { undergraduate_size: number | null; institution_type: string | null; net_price_avg: number | null };
};

// Use the same student-only identity for every private read, including when
// local development uses the service client. Never join saves into a family
// or staff query. Only the student's own detail page asks for a single note.
async function collegeListOwner() {
  const ctx = await resolveUserAndFirm();
  if (ctx?.role !== "student") return null;
  const db = getDb();
  try {
    return { db, ctx, studentId: await requireOwnStudent(db, ctx) };
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
}

const PRIVATE_NOTE_COLUMNS = "college_id, note, updated_at";

export async function getMyCollegeNote(collegeId: string): Promise<PrivateCollegeNote | null> {
  const owner = await collegeListOwner();
  if (!owner) return null;
  const { db, ctx, studentId } = owner;
  const { data, error } = await db.from("student_saved_colleges")
    .select(PRIVATE_NOTE_COLUMNS)
    .eq("firm_id", ctx.firmId).eq("student_id", studentId).eq("user_id", ctx.dbUserId)
    .eq("college_id", collegeId).maybeSingle();
  if (error) throw new Error("Unable to load your private note");
  return data;
}

export async function getStudentCollegeList(planning = false) {
  const owner = await collegeListOwner();
  if (!owner) return null;
  const { db, ctx, studentId } = owner;
  const [listed, saves, suggestions, unlocked, progress] = await Promise.all([
    readCollegeCatalog((from, to, options) => db.from("student_colleges")
      .select(
        `id, college_id, category, round_type, intended_major, status,
         interview_status, interview_at, engagement_log_json,
         colleges(id, name, slug, city, state_region, acceptance_rate, sat_avg, act_avg,
                  undergraduate_size, tuition_in_state, tuition_out_state,
                  net_price_avg, graduation_rate, retention_rate,
                  earnings_median_10yr, institution_type, locale_type,
                  usnews_national_rank, usnews_liberal_arts_rank)`, options
      )
      .eq("firm_id", ctx.firmId)
      .eq("student_id", studentId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }).order("id").range(from, to)),
    readCollegeCatalog((from, to, options) => db.from("student_saved_colleges")
      .select(`${PRIVATE_NOTE_COLUMNS}, private_interest, open_questions, list_position, college:colleges(id, name, city, state_region, website_url, undergraduate_size, institution_type, net_price_avg)`, options)
      .eq("firm_id", ctx.firmId).eq("student_id", studentId).eq("user_id", ctx.dbUserId)
      .order("created_at", { ascending: false }).order("id").range(from, to)),
    suggestionThreads(db, ctx.firmId, studentId, true),
    hasFinishedListStage(db, ctx.firmId, studentId, ctx.dbUserId),
    // Read progress only for the planning view. Interest comes exclusively
    // from the student's private saves, never from either staff rating.
    planning ? Promise.all([
      readCollegeCatalog((from, to, options) => db.from("applications")
        .select("id, student_college_id, college_id, application_type, stage, deadline_at, deadline_source, submitted_at, checklist_json", options)
        .eq("firm_id", ctx.firmId).eq("student_id", studentId)
        .order("id").range(from, to)),
      readCollegeCatalog((from, to, options) => db.from("essay_drafts")
        .select("student_college_id, application_id, status", options)
        .eq("firm_id", ctx.firmId).eq("student_id", studentId)
        .in("visibility_scope", ["student", "family", "firm"]).eq("application_phase", "application")
        .or("student_college_id.not.is.null,application_id.not.is.null")
        .order("id").range(from, to)),
      getFirmTodayIso(),
    ]) : null,
  ]);
  // The untyped Supabase client infers an array for a to-one relationship.
  const saved = saves.map((row) => {
    const college = Array.isArray(row.college) ? row.college[0] : row.college;
    if (!college) throw new Error("Unable to load a saved college");
    return { ...row, college } as SavedCollege;
  });
  const plan = progress && buildCollegePlan(listed, saved, ...progress);
  // ownerKey scopes per-browser view settings to this student.
  return { listed, saved, suggestions, unlocked, plan, ownerKey: `${ctx.firmId}:${ctx.dbUserId}` };
}

// ---------------------------------------------------------------------------
// Student portal: profile (test scores, activities, awards)
// ---------------------------------------------------------------------------

export async function getStudentProfile() {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return null;

  const { ctx, studentId, db } = resolved;

  const [student, profile] = await Promise.all([
    db
      .from("students")
      .select(
        "id, first_name, last_name, graduation_year, school_name, school_type, gpa_unweighted, gpa_weighted, class_rank, intended_majors_json, academic_interests, extracurricular_summary"
      )
      .eq("id", studentId)
      .eq("firm_id", ctx.firmId)
      .single(),
    db
      .from("student_profiles")
      // Explicit list: counselor-private fields (strategy notes, ratings,
      // risk flags) must never reach the portal.
      .select(
        "testing_summary_json, awards_json, activities_json, budget_range, financial_aid_interest, sat_score, act_score, geographic_preferences, target_school_type, financial_aid_needed, intake_submitted_at"
      )
      .eq("student_id", studentId)
      .single(),
  ]);

  if (!student.data) return null;

  return {
    ...student.data,
    profile: profile.data ?? null,
  };
}

// ---------------------------------------------------------------------------
// Parent portal: college lists for all children
// ---------------------------------------------------------------------------

export async function getParentCollegeLists() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return { students: [], colleges: [] };

  const { ctx, students, studentIds, db } = resolved;
  if (studentIds.length === 0) return { students, colleges: [] };

  const { data, error } = await db
    .from("student_colleges")
    .select(
      `id, category, round_type, intended_major, status, student_id,
       students(first_name, last_name),
       colleges(id, name, slug, city, state_region, acceptance_rate, sat_avg, act_avg,
                undergraduate_size, tuition_in_state, tuition_out_state, net_price_avg,
                graduation_rate, retention_rate, earnings_median_10yr,
                institution_type, locale_type,
                usnews_national_rank, usnews_liberal_arts_rank)`
    )
    .eq("firm_id", ctx.firmId)
    .in("student_id", studentIds)
    // Off the list: the student page keeps these in its own "Removed" section.
    .neq("status", "removed")
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("Failed to fetch parent college lists:", error);
    return { students, colleges: [] };
  }
  return { students, colleges: data ?? [] };
}

// ---------------------------------------------------------------------------
// Recent activity (audit_events)
// ---------------------------------------------------------------------------
export async function getRecentActivity() {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];

  const db = getDb();
  const { data } = await db
    .from("audit_events")
    .select("id, entity_type, entity_id, action_type, metadata_json, created_at")
    .eq("firm_id", ctx.firmId)
    .order("created_at", { ascending: false })
    .limit(10);

  const visible=[];
  for(const event of data ?? []) {
    if(event.entity_type==='task' && event.entity_id) {
      try {await requireTaskReadAccess(db,ctx,event.entity_id);} catch {continue;}
    }
    // Proposal events name a prospect and a price: show them only to staff
    // who may open that proposal. Each event carries its proposal's author,
    // so the same rule as requireProposalAccess applies without a lookup.
    if (event.entity_type === "proposal") {
      const authorId = (event.metadata_json as { author_user_id?: string } | null)
        ?.author_user_id;
      if (!proposalAccessAllowed({ role: ctx.role, isAuthor: authorId === ctx.dbUserId })) {
        continue;
      }
    }
    visible.push(event);
  }
  return visible;
}

// ---------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Server-side pagination (fix plan 11.1)
// ---------------------------------------------------------------------------
// Roster lists (students / families / documents) fetch one page from the DB
// with an exact count and a server-side sort, instead of pulling the whole
// firm and slicing in the browser. `DataTable` renders the page as-is and
// drives page/sort through URL params.

export interface Paginated<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const LIST_PAGE_SIZE = 25;

export interface ListSort {
  key: string;
  dir: "asc" | "desc";
}

/** Clamp an incoming page to a positive integer. */
function resolvePage(page?: number): number {
  return page && Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
}

/** Inclusive [from, to] row bounds for a 1-based page. */
function pageBounds(page: number, pageSize: number): { from: number; to: number } {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

const EMPTY_PAGE = <T,>(page: number): Paginated<T> => ({
  rows: [],
  total: 0,
  page,
  pageSize: LIST_PAGE_SIZE,
});

export async function getStudents(filters?: {
  search?: string;
  status?: string;
  graduationYear?: string;
  page?: number;
  sort?: ListSort;
}): Promise<Paginated<{
  id: string;
  first_name: string;
  last_name: string;
  graduation_year: number;
  school_name: string | null;
  status: string;
  counselor_name: string | null;
}>> {
  const page = resolvePage(filters?.page);
  const ctx = await resolveUserAndFirm();
  if (!ctx) return EMPTY_PAGE(page);

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return EMPTY_PAGE(page);

  const db = getDb();
  const { from, to } = pageBounds(page, LIST_PAGE_SIZE);
  const asc = filters?.sort?.dir !== "desc";

  let query = db
    .from("students")
    .select(
      `id, first_name, last_name, graduation_year, school_name, status,
       student_staff_assignments(user_id, assignment_type, is_primary,
         users:user_id(first_name, last_name)
       )`,
      { count: "exact" }
    )
    .eq("firm_id", ctx.firmId);

  // Server-side sort — only over real DB columns. counselor_name is a derived
  // join field and is intentionally not sortable.
  if (filters?.sort?.key === "graduation_year") {
    query = query.order("graduation_year", { ascending: asc });
  } else if (filters?.sort?.key === "status") {
    query = query.order("status", { ascending: asc });
  } else {
    query = query
      .order("last_name", { ascending: asc })
      .order("first_name", { ascending: asc });
  }

  // Archived students leave the roster but stay reachable through the
  // Archived filter (fix plan 7.5) — that's also how they get restored.
  if (filters?.status === "archived") {
    query = query.not("archived_at", "is", null);
  } else {
    query = query.is("archived_at", null);
    if (filters?.status) {
      query = query.eq("status", filters.status);
    }
  }

  if (scopedIds !== null) {
    query = query.in("id", scopedIds);
  }
  if (filters?.graduationYear) {
    query = query.eq("graduation_year", parseInt(filters.graduationYear));
  }
  if (filters?.search) {
    query = query.or(
      `first_name.ilike.%${filters.search}%,last_name.ilike.%${filters.search}%`
    );
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    console.error("Failed to fetch students:", error);
    return EMPTY_PAGE(page);
  }

  const rows = (data ?? []).map((s) => {
    const assignments = (s as Record<string, unknown>)
      .student_staff_assignments as
      | Array<{
          is_primary: boolean;
          users: { first_name: string; last_name: string };
        }>
      | undefined;
    const primary = assignments?.find((a) => a.is_primary);
    const counselor = primary?.users ?? assignments?.[0]?.users;
    return {
      id: s.id,
      first_name: s.first_name,
      last_name: s.last_name,
      graduation_year: s.graduation_year,
      school_name: s.school_name,
      status: s.status,
      counselor_name: counselor
        ? `${counselor.first_name} ${counselor.last_name}`
        : null,
    };
  });

  return { rows, total: count ?? rows.length, page, pageSize: LIST_PAGE_SIZE };
}

export async function getStudentById(id: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();
  const { data: student } = await db
    .from("students")
    .select(
      `*,
       student_profiles(*),
       families(household_name)`
    )
    .eq("id", id)
    .eq("firm_id", ctx.firmId)
    .single();

  if (!student) return null;

  // Fetch related counts in parallel
  const [tasks, applications, notes, staff] = await Promise.all([
    db
      .from("tasks")
      .select("id, title, status, due_at, due_on, due_timezone, priority")
      .eq("firm_id", ctx.firmId)
      .eq("student_id", id)
      .in("status", TASK_OPEN_STATUSES)
      .order("due_at", { ascending: true })
      .limit(5),
    db
      .from("applications")
      .select("id, stage, deadline_at, college_id, colleges(name)")
      .eq("firm_id", ctx.firmId)
      .eq("student_id", id)
      .order("deadline_at", { ascending: true }),
    db
      .from("notes")
      .select("id, title, body, created_at, note_type, visibility_scope")
      .is("archived_at", null)
      .eq("firm_id", ctx.firmId)
      .eq("student_id", id)
      .order("created_at", { ascending: false })
      .limit(5),
    db
      .from("student_staff_assignments")
      .select("id, assignment_type, is_primary, users:user_id(first_name, last_name)")
      .eq("firm_id", ctx.firmId)
      .eq("student_id", id),
  ]);

  return {
    ...student,
    upcomingTasks: tasks.data ?? [],
    applications: applications.data ?? [],
    recentNotes: notes.data ?? [],
    staffAssignments: staff.data ?? [],
  };
}

/**
 * Request-deduplicated getStudentById for the student workspace (fix plan
 * 13.0): the shared layout (header, sub-nav, rail) and the sub-page it wraps
 * both need the student, and React's cache() makes that one query per
 * request instead of two.
 */
export const getStudentByIdCached = cache(getStudentById);

export interface StudentRailEntry {
  id: string;
  first_name: string;
  last_name: string;
  graduation_year: number;
  status: string;
}

/**
 * The student workspace rail (fix plan 13.0): every non-archived student
 * the caller may see, for the class-year-grouped switcher beside a
 * student's pages. Same scoping as getStudentsForSelect (role-scoped staff
 * see only assigned students); archived students are reachable from the
 * roster's archive filter, not here.
 */
export const getStudentRailCached = cache(getStudentRailImpl);
export async function getStudentRail(): Promise<StudentRailEntry[]> {
  return getStudentRailCached();
}

async function getStudentRailImpl(): Promise<StudentRailEntry[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();
  let query = db
    .from("students")
    .select("id, first_name, last_name, graduation_year, status")
    .eq("firm_id", ctx.firmId)
    .neq("status", "archived")
    .order("graduation_year", { ascending: true })
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });
  if (scopedIds !== null) query = query.in("id", scopedIds);
  const { data, error } = await query;
  assertNoQueryError(error, "getStudentRail");
  return (data ?? []) as StudentRailEntry[];
}

export interface FamilyRailEntry {
  id: string;
  household_name: string;
  /** Non-archived students visible to the caller (hint in the rail). */
  student_count: number;
}

/**
 * The family workspace rail (fix plan 13.0): every non-archived household
 * the caller may see, grouped alphabetically in the UI. Same scoping as
 * getFamilies (role-scoped staff see only households with an assigned
 * student); archived households stay reachable from the roster's archive
 * filter.
 */
export const getFamilyRailCached = cache(getFamilyRailImpl);
export async function getFamilyRail(): Promise<FamilyRailEntry[]> {
  return getFamilyRailCached();
}

async function getFamilyRailImpl(): Promise<FamilyRailEntry[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();
  const studentsSelect =
    scopedIds === null ? "students(id, status)" : "students!inner(id, status)";
  let query = db
    .from("families")
    .select(`id, household_name, ${studentsSelect}`)
    .eq("firm_id", ctx.firmId)
    .is("archived_at", null)
    .order("household_name", { ascending: true });
  if (scopedIds !== null) query = query.in("students.id", scopedIds);
  const { data, error } = await query;
  assertNoQueryError(error, "getFamilyRail");

  return (data ?? []).map((f) => {
    const students = (((f as Record<string, unknown>).students as
      | Array<{ id: string; status: string }>
      | undefined) ?? []).filter((s) => s.status !== "archived");
    return {
      id: f.id as string,
      household_name: f.household_name as string,
      student_count: students.length,
    };
  });
}

/**
 * Student ids of one household in the caller's firm — the pivot for the
 * family workspace's Tasks/Documents/Meetings pages (13.0), which are
 * per-student records. Tenancy: firm_id on the lookup.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getFamilyStudentIds(
  firmId: string,
  familyId: string
): Promise<string[]> {
  // The family id is a route param; anything but a UUID is a 404 upstream,
  // and never reaches a PostgREST filter string (getDocuments' `or`).
  if (!UUID_RE.test(familyId)) return [];
  const db = getDb();
  const { data, error } = await db
    .from("students")
    .select("id")
    .eq("firm_id", firmId)
    .eq("family_id", familyId);
  assertNoQueryError(error, "getFamilyStudentIds");
  return (data ?? []).map((s) => s.id);
}

export async function getCollegeListExportData(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  // Scoped staff may only export their assigned students' lists.
  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && !scopedIds.includes(studentId)) return null;

  const db = getDb();
  const [studentRes, firmRes, settingsRes, collegesRes, staffRes, generatorRes] =
    await Promise.all([
      db
        .from("students")
        .select(
          "id, first_name, last_name, graduation_year, school_name, school_type"
        )
        .eq("id", studentId)
        .eq("firm_id", ctx.firmId)
        .single(),
      db.from("firms").select("name").eq("id", ctx.firmId).single(),
      db
        .from("firm_settings")
        .select("branding_logo_url, primary_color")
        .eq("firm_id", ctx.firmId)
        .single(),
      db
        .from("student_colleges")
        .select(
          `id, category, round_type, intended_major, status, notes, sort_order,
           colleges(id, name, city, state_region, acceptance_rate,
                    institution_type),
           applications(id, stage, application_type, deadline_at)`
        )
        .eq("firm_id", ctx.firmId)
        .eq("student_id", studentId)
        .order("sort_order", { ascending: true }),
      db
        .from("student_staff_assignments")
        .select(
          "assignment_type, is_primary, users:user_id(first_name, last_name, email)"
        )
        .eq("firm_id", ctx.firmId)
        .eq("student_id", studentId),
      db
        .from("users")
        .select("first_name, last_name, email")
        .eq("id", ctx.dbUserId)
        .single(),
    ]);

  if (!studentRes.data || !firmRes.data) return null;

  const colleges = (collegesRes.data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const apps = r.applications as
      | Array<{
          id: string;
          stage: string;
          application_type: string;
          deadline_at: string | null;
        }>
      | undefined;
    const college = r.colleges as
      | {
          id: string;
          name: string;
          city: string | null;
          state_region: string | null;
          acceptance_rate: number | null;
          institution_type: string | null;
        }
      | Array<{
          id: string;
          name: string;
          city: string | null;
          state_region: string | null;
          acceptance_rate: number | null;
          institution_type: string | null;
        }>
      | null;
    return {
      id: r.id as string,
      category: r.category as string,
      round_type: (r.round_type as string | null) ?? null,
      intended_major: (r.intended_major as string | null) ?? null,
      status: r.status as string,
      notes: (r.notes as string | null) ?? null,
      sort_order: r.sort_order as number,
      college: Array.isArray(college) ? college[0] ?? null : college,
      application: Array.isArray(apps) && apps.length > 0 ? apps[0] : null,
    };
  });

  const assignments = (staffRes.data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const u = r.users as
      | { first_name: string; last_name: string; email: string }
      | Array<{ first_name: string; last_name: string; email: string }>
      | null;
    const user = Array.isArray(u) ? u[0] ?? null : u;
    return {
      assignment_type: r.assignment_type as string,
      is_primary: r.is_primary as boolean,
      user,
    };
  });

  return {
    firm: {
      name: firmRes.data.name as string,
      logo_url: settingsRes.data?.branding_logo_url ?? null,
      primary_color: settingsRes.data?.primary_color ?? null,
    },
    student: studentRes.data,
    colleges,
    assignments,
    generatedBy: generatorRes.data,
    generatedAt: new Date().toISOString(),
  };
}

export async function getStudentInvitation(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();
  const { data } = await db
    .from("student_invitations")
    .select("id, email, status, sent_at, accepted_at")
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .in("status", ["pending", "accepted"])
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data;
}

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------
/**
 * Applications for the counselor board and timeline. The stage and deadline
 * filters apply client-side (lib/applications/season.ts) so the season
 * overview can count the whole season within the other filters.
 */
export async function getApplications(filters?: {
  search?: string;
  stage?: string;
  studentId?: string;
  round?: string;
}): Promise<SeasonApplication[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();
  let query = db
    .from("applications")
    .select(
      `id, stage, application_type, deadline_at, submitted_at, decision_result,
       decision_at, checklist_json,
       students(id, first_name, last_name),
       colleges(id, name, slug)`
    )
    .eq("firm_id", ctx.firmId)
    .order("deadline_at", { ascending: true, nullsFirst: false });

  if (scopedIds !== null) {
    query = query.in("student_id", scopedIds);
  }
  if (filters?.stage) {
    query = query.eq("stage", filters.stage);
  }
  if (filters?.studentId) {
    query = query.eq("student_id", filters.studentId);
  }
  if (filters?.round) {
    query = query.eq("application_type", filters.round);
  }
  const [{ data, error }, timezone] = await Promise.all([query, getFirmTimezone()]);

  if (error) {
    console.error("Failed to fetch applications:", error);
    return [];
  }

  let results = (data ?? []).map((a) => {
    const student = (a as Record<string, unknown>).students as
      | { id: string; first_name: string; last_name: string }
      | undefined;
    const college = (a as Record<string, unknown>).colleges as
      | { id: string; name: string; slug: string }
      | undefined;
    const checklist = parseChecklist(
      (a as Record<string, unknown>).checklist_json
    );
    return {
      id: a.id,
      stage: a.stage,
      application_type: a.application_type,
      deadline_at: a.deadline_at,
      // submitted_at is an instant; the board shows the firm's calendar day.
      submitted_on: a.submitted_at
        ? firmTodayIso(Date.parse(a.submitted_at), timezone ?? "America/New_York")
        : null,
      decision_result: a.decision_result,
      decision_at: a.decision_at,
      checklist_done: (checklist ?? []).filter((c) => c.done).length,
      checklist_total: (checklist ?? []).length,
      checklist_next: (checklist ?? []).find((c) => !c.done)?.label ?? null,
      student_id: student?.id ?? "",
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : "Unknown",
      college_id: college?.id ?? "",
      college_name: college?.name ?? "Unknown",
    };
  });

  if (filters?.search) {
    const term = filters.search.toLowerCase();
    results = results.filter(
      (a) =>
        a.student_name.toLowerCase().includes(term) ||
        a.college_name.toLowerCase().includes(term)
    );
  }

  return results;
}

export async function getStudentsForSelect() {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();
  let query = db
    .from("students")
    .select("id, first_name, last_name")
    .eq("firm_id", ctx.firmId)
    .eq("status", "active")
    .is("archived_at", null)
    .order("last_name", { ascending: true });
  if (scopedIds !== null) {
    query = query.in("id", scopedIds);
  }
  const { data } = await query;

  return (data ?? []).map((s) => ({
    id: s.id,
    name: `${s.first_name} ${s.last_name}`,
  }));
}

export async function getCollegesForSelect() {
  const db = getDb();
  return readCollegeCatalog((from, to, options) =>
    db.from("colleges").select("id, name", options).order("name").order("id").range(from, to)
  );
}

// ---------------------------------------------------------------------------
// Staff: student college list (per-student view)
// ---------------------------------------------------------------------------
export async function getStudentColleges(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const db = getDb();
  const { data, error } = await db
    .from("student_colleges")
    .select(
      `id, student_id, category, round_type, intended_major, status, interest_level,
       counselor_fit_rating, notes, sort_order,
       interview_status, interview_at, engagement_log_json,
       colleges(id, name, slug, city, state_region, website_url,
                acceptance_rate, sat_avg, act_avg,
                undergraduate_size, tuition_in_state, tuition_out_state,
                net_price_avg, graduation_rate, retention_rate,
                earnings_median_10yr, median_debt, federal_loan_rate,
                institution_type, locale_type, scorecard_synced_at,
                usnews_national_rank, usnews_liberal_arts_rank, usnews_business_rank),
       applications(id, stage, application_type, deadline_at, submitted_at, decision_result)`
    )
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    assertNoQueryError(error, "getStudentColleges");
    return [];
  }
  // Flatten the to-many `applications` relation into a single row when
  // present (every student_college has at most one application in our model).
  return (data ?? []).map((sc) => {
    const apps = (sc as Record<string, unknown>).applications as
      | Array<{
          id: string;
          stage: string;
          application_type: string;
          deadline_at: string | null;
          submitted_at: string | null;
          decision_result: string | null;
        }>
      | undefined;
    const application = Array.isArray(apps) && apps.length > 0 ? apps[0] : null;
    return { ...(sc as Record<string, unknown>), application };
  });
}

// ---------------------------------------------------------------------------
// College Planning (student_colleges + scorecard data)
// ---------------------------------------------------------------------------
export async function getCollegePlanningList(filters?: {
  search?: string;
  category?: string;
}) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();
  let query = db
    .from("student_colleges")
    .select(
      `id, student_id, category, round_type, intended_major, status, interest_level, sort_order,
       students(id, first_name, last_name),
       colleges(id, name, slug, acceptance_rate, sat_avg, act_avg,
                undergraduate_size, tuition_in_state, tuition_out_state,
                net_price_avg, graduation_rate, retention_rate,
                earnings_median_10yr, median_debt, federal_loan_rate,
                institution_type, locale_type, scorecard_synced_at,
                usnews_national_rank, usnews_liberal_arts_rank, usnews_business_rank)`
    )
    .eq("firm_id", ctx.firmId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (scopedIds !== null) {
    query = query.in("student_id", scopedIds);
  }
  if (filters?.category) {
    query = query.eq("category", filters.category);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch college planning list:", error);
    return [];
  }

  let results = (data ?? []).map((sc) => {
    const student = (sc as Record<string, unknown>).students as
      | { id: string; first_name: string; last_name: string }
      | undefined;
    const college = (sc as Record<string, unknown>).colleges as
      | {
          id: string;
          name: string;
          slug: string;
          acceptance_rate: number | null;
          sat_avg: number | null;
          act_avg: number | null;
          undergraduate_size: number | null;
          tuition_in_state: number | null;
          tuition_out_state: number | null;
          net_price_avg: number | null;
          graduation_rate: number | null;
          retention_rate: number | null;
          earnings_median_10yr: number | null;
          median_debt: number | null;
          federal_loan_rate: number | null;
          institution_type: string | null;
          locale_type: string | null;
          scorecard_synced_at: string | null;
          usnews_national_rank: number | null;
          usnews_liberal_arts_rank: number | null;
          usnews_business_rank: number | null;
        }
      | undefined;
    return {
      id: sc.id,
      category: sc.category,
      round_type: sc.round_type,
      intended_major: sc.intended_major,
      status: sc.status,
      interest_level: sc.interest_level,
      sort_order: (sc as Record<string, unknown>).sort_order as number,
      student_id: student?.id ?? "",
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : "Unknown",
      college_id: college?.id ?? "",
      college_name: college?.name ?? "Unknown",
      college_slug: college?.slug ?? "",
      acceptance_rate: college?.acceptance_rate ?? null,
      sat_avg: college?.sat_avg ?? null,
      act_avg: college?.act_avg ?? null,
      undergraduate_size: college?.undergraduate_size ?? null,
      tuition_in_state: college?.tuition_in_state ?? null,
      tuition_out_state: college?.tuition_out_state ?? null,
      net_price_avg: college?.net_price_avg ?? null,
      graduation_rate: college?.graduation_rate ?? null,
      retention_rate: college?.retention_rate ?? null,
      earnings_median_10yr: college?.earnings_median_10yr ?? null,
      median_debt: college?.median_debt ?? null,
      federal_loan_rate: college?.federal_loan_rate ?? null,
      institution_type: college?.institution_type ?? null,
      locale_type: college?.locale_type ?? null,
      usnews_national_rank: college?.usnews_national_rank ?? null,
      usnews_liberal_arts_rank: college?.usnews_liberal_arts_rank ?? null,
      usnews_business_rank: college?.usnews_business_rank ?? null,
      has_scorecard: !!college?.scorecard_synced_at,
    };
  });

  if (filters?.search) {
    const term = filters.search.toLowerCase();
    results = results.filter(
      (r) =>
        r.student_name.toLowerCase().includes(term) ||
        r.college_name.toLowerCase().includes(term)
    );
  }

  return results;
}

export async function getCollegeDetail(collegeId: string) {
  const db = getDb();
  const { data } = await db
    .from("colleges")
    .select("*")
    .eq("id", collegeId)
    .single();

  return data;
}

// ---------------------------------------------------------------------------
// College Discovery & Search
// ---------------------------------------------------------------------------
export interface CollegeDiscoveryFilters {
  search?: string;
  state?: string;
  institution_type?: string;
  locale_type?: string;
  acceptance_rate_min?: number;
  acceptance_rate_max?: number;
  sat_min?: number;
  sat_max?: number;
  act_min?: number;
  act_max?: number;
  tuition_max?: number;
  enrollment_min?: number;
  enrollment_max?: number;
  graduation_rate_min?: number;
  usnews_rank_max?: number;
}

export async function discoverColleges(filters?: CollegeDiscoveryFilters) {
  const db = getDb();

  let query = db
    .from("colleges")
    .select("*")
    .order("name", { ascending: true });

  if (filters?.search) {
    query = query.ilike("name", `%${filters.search}%`);
  }
  if (filters?.state) {
    query = query.eq("state_region", filters.state);
  }
  if (filters?.institution_type) {
    query = query.eq("institution_type", filters.institution_type);
  }
  if (filters?.locale_type) {
    query = query.eq("locale_type", filters.locale_type);
  }
  if (filters?.acceptance_rate_min != null) {
    query = query.gte("acceptance_rate", filters.acceptance_rate_min);
  }
  if (filters?.acceptance_rate_max != null) {
    query = query.lte("acceptance_rate", filters.acceptance_rate_max);
  }
  if (filters?.sat_min != null) {
    query = query.gte("sat_avg", filters.sat_min);
  }
  if (filters?.sat_max != null) {
    query = query.lte("sat_avg", filters.sat_max);
  }
  if (filters?.act_min != null) {
    query = query.gte("act_avg", filters.act_min);
  }
  if (filters?.act_max != null) {
    query = query.lte("act_avg", filters.act_max);
  }
  if (filters?.tuition_max != null) {
    query = query.lte("tuition_out_state", filters.tuition_max);
  }
  if (filters?.enrollment_min != null) {
    query = query.gte("undergraduate_size", filters.enrollment_min);
  }
  if (filters?.enrollment_max != null) {
    query = query.lte("undergraduate_size", filters.enrollment_max);
  }
  if (filters?.graduation_rate_min != null) {
    query = query.gte("graduation_rate", filters.graduation_rate_min);
  }
  if (filters?.usnews_rank_max != null) {
    query = query.or(
      `usnews_national_rank.lte.${filters.usnews_rank_max},usnews_liberal_arts_rank.lte.${filters.usnews_rank_max}`
    );
  }

  const { data, error } = await query.limit(200);

  if (error) {
    console.error("Failed to discover colleges:", error);
    return [];
  }

  return data ?? [];
}

export async function getCollegeStates() {
  const db = getDb();
  const rows = await readCollegeCatalog((from, to, options) =>
    db.from("colleges").select("state_region", options).not("state_region", "is", null)
      .order("state_region").order("id").range(from, to)
  );
  return [...new Set(rows.map((row) => row.state_region as string))];
}

// ---------------------------------------------------------------------------
// College Comparison
// ---------------------------------------------------------------------------
export async function getCollegesForComparison(collegeIds: string[]) {
  if (collegeIds.length === 0) return [];

  const db = getDb();
  const { data } = await db
    .from("colleges")
    .select("*")
    .in("id", collegeIds);

  return data ?? [];
}

// ---------------------------------------------------------------------------
// College Recommendations
// ---------------------------------------------------------------------------
export async function getCollegeRecommendations(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return { student: null, recommendations: [] };

  const db = getDb();
  try { await requireInterviewAccess(db,ctx,studentId); } catch { return {student:null,recommendations:[]}; }

  // Get student + profile
  const { data: student } = await db
    .from("students")
    .select("*, student_profiles(*)")
    .eq("id", studentId)
    .eq("firm_id", ctx.firmId)
    .single();

  if (!student) return { student: null, recommendations: [] };

  const profile = Array.isArray(student.student_profiles)
    ? student.student_profiles[0]
    : student.student_profiles;

  // Get colleges already on this student's list
  const { data: existing } = await db
    .from("student_colleges")
    .select("college_id")
    .eq("student_id", studentId)
    .eq("firm_id", ctx.firmId);

  const interview = await db.from("student_interview_answers").select("id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,discussion_requested,answer,state,audience,revision,updated_at").eq("firm_id",ctx.firmId).eq("student_id",studentId).eq("respondent_kind","student");
  if(interview.error)throw new Error("Unable to load interview preferences");
  const preferences=fitPreferences((interview.data??[]) as InterviewAnswer[]);
  const list=listProfile((interview.data??[]) as InterviewAnswer[]);
  const existingIds = new Set((existing ?? []).map((e) => e.college_id));

  const allColleges = (await getCollegeCatalog(db, ctx)).filter((college) => college.scorecard_synced_at);

  // v3 interview: stage 1 college-list answers drive filtering and scoring
  // (src/lib/colleges/list-fit.ts, unit-tested). Students who have only the
  // earlier v2 answers keep the earlier scoring below until they redo stage 1.
  if (list.hasAny) {
    let homeState: string | null = null;
    if (student.family_id) {
      const family = await db.from("families").select("state_region").eq("firm_id", ctx.firmId).eq("id", student.family_id).maybeSingle();
      if (family.error) throw new Error("Unable to load the family's home state");
      homeState = family.data?.state_region ?? null;
    }
    const all = allColleges
      .filter((c) => !existingIds.has(c.id))
      .map((college) => ({
        ...college,
        ...scoreCollegeWithListProfile(profile, college, list, homeState, college.officialFacts),
        odds: classifyAdmissionOdds(profile, college),
      }));
    const excluded = all.filter((c) => c.excludedReasons.length > 0);
    const reasonCounts = new Map<string, number>();
    for (const c of excluded) {
      const key = c.excludedReasons[0].replace(/^In [A-Z]{2}, /, "In ").replace(/^[\d,]+ undergraduates \(/, "Size (").replace(/\.$/, "");
      reasonCounts.set(key, (reasonCounts.get(key) ?? 0) + 1);
    }
    return {
      student,
      recommendations: selectRecommendations(all, 20),
      excluded: {
        total: excluded.length,
        reasons: [...reasonCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([reason, count]) => ({ reason, count })),
        // The best-scoring excluded schools plus any the student named, for review.
        colleges: [...excluded.filter((c) => c.namedByStudent), ...excluded.filter((c) => !c.namedByStudent).sort((a, b) => b.score - a.score).slice(0, 10)]
          .map((c) => ({ id: c.id, name: c.name, state_region: c.state_region, score: c.score, reasons: c.excludedReasons, namedByStudent: c.namedByStudent })),
      },
      interviewVersion: 3 as const,
      hasWrittenDealbreakers: list.hasWrittenDealbreakers,
    };
  }

  // Score each college against the profile (pure logic in
  // src/lib/colleges/recommendation.ts, unit-tested).
  const scored = allColleges
    .filter((c) => !existingIds.has(c.id))
    .map((college) => ({
      ...college,
      ...scoreCollegeWithInterview(profile, college,preferences),
      odds: classifyAdmissionOdds(profile, college),
    }))
    .filter((c) => c.score > 0 || c.fitComparisons.length > 0)
    .sort((a, b) => a.requirementMismatches-b.requirementMismatches || b.score-a.score)
    .slice(0, 20);

  return { student, recommendations: scored };
}

// ---------------------------------------------------------------------------
// College discovery. Search covers the whole catalog, including schools
// awaiting their first sync. Only synced schools enter personalized rankings.
// ---------------------------------------------------------------------------

const CATALOG_COLUMNS =
  "id, name, city, state_region, website_url, undergraduate_size, locale_type, institution_type, acceptance_rate, sat_avg, act_avg, net_price_avg, tuition_in_state, tuition_out_state, graduation_rate, earnings_median_10yr, scorecard_synced_at, scorecard_id";

/** Both feeds are optional. Never broaden visibility if a publication
 * request fails or a deployment temporarily lacks one of the RPCs. */
const universityFacts = cache(async (firmId: string, actorId: string) => {
  const db = getDb();
  const actor = { p_firm: firmId, p_actor: actorId };
  const [curated, discovered] = await Promise.all([
    db.rpc("published_college_sources", { ...actor, p_unit_ids: Array.from(campuses.keys()) }),
    readCollegeCatalog<DiscoveryPublication>((from, to, options) =>
      db.rpc("published_discovered_sources", { ...actor, p_unit_ids: Array.from(eligibleCampuses.keys()) }, options)
        .order("source_id").range(from, to)).catch(() => {
      console.error("College discovery feed unavailable");
      return [];
    }),
  ]);
  if (curated.error) console.error("College source feed unavailable", curated.error.code);
  return addPublishedDiscoveries(publishedFacts(curated.data ?? []), discovered);
});

// Request only the campuses visible on this profile, comparison or workspace.
// There is no rankings query while searching, filtering or scoring the catalog.
async function universityRankingLinks(db: SupabaseClient, ctx: ActorContext, ids: (number | null)[]) {
  const units = ids.filter((id): id is number => id != null && discoveryCampuses.has(id));
  if (!units.length) return rankingLinks([]);
  const rows = await readCollegeCatalog<RankingPublication>((from, to, options) =>
    db.rpc("published_college_ranking_links", {
      p_firm: ctx.firmId, p_actor: ctx.dbUserId, p_unit_ids: units,
    }, options).order("source_id").range(from, to)
  ).catch(() => {
    console.error("University ranking links unavailable");
    return [];
  });
  return rankingLinks(rows);
}

async function readDiscoveryLedger(db: ReturnType<typeof getDb>, table: "college_discovery_runs" | "college_ranking_runs") {
  const validate = table === "college_ranking_runs" ? rankingUrl : publicUrl;
  const [summary, recent] = await Promise.all([
    readCollegeCatalog<DiscoveryRun & { id: string }>((from, to, options) => db.from(table)
      .select("id,scorecard_id,started_at,status,pages_checked,candidates,origin,retry_count", options)
      .order("started_at", { ascending: false }).order("id").range(from, to)),
    db.from(table).select("id,diagnostics").order("started_at", { ascending: false }).order("id").limit(40)
      .returns<{ id: string; diagnostics: PageDiagnostic[] }[]>(),
  ]);
  const logs = new Map((recent.data ?? []).map((r) => [r.id, r.diagnostics]));
  return summary.map((run) => {
    const campus = discoveryCampuses.get(run.scorecard_id);
    const diagnostics = logs.get(run.id)?.filter((p) => campus && validate(campus, p.url)?.href === p.url);
    return { ...run, diagnostics };
  });
}

/** Staff receive the current passage and only their own firm's decisions.
 * Omit reviewer identities and never expose raw checks to portal clients. */
export async function getCollegeSourceReview() {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !canReviewCollegeSources(ctx.role)) return null;
  const db = getDb();
  const [checks, decisions, runs, rankingRuns, rankingChecks, config, pending] = await Promise.all([
    readCollegeCatalog((from, to, options) => db.from("college_source_checks")
      .select(checkColumns, options).neq("category", "ranking").order("source_id").range(from, to)),
    readCollegeCatalog((from, to, options) => db.from("college_source_reviews")
      .select("source_id,revision,decision,review_id,reviewed_at", options)
      .eq("firm_id", ctx.firmId).order("source_id").range(from, to)),
    readDiscoveryLedger(db, "college_discovery_runs"),
    readDiscoveryLedger(db, "college_ranking_runs").catch(() => null),
    readCollegeCatalog((from, to, options) => db.from("college_source_checks")
      .select(`${checkColumns},ranking` as const, options)
      .eq("category", "ranking").order("source_id").range(from, to)).catch(() => null),
    db.rpc("college_discovery_config", { p_firm: ctx.firmId, p_actor: ctx.dbUserId }).returns<DiscoveryConfig[]>(),
    db.from("college_discovery_requests").select("feed,scorecard_id,requested_at").in("status", ["pending", "processing"])
      .order("requested_at").limit(12).returns<PendingRequest[]>(),
  ]);
  const settings = Array.isArray(config.data) ? config.data : [];
  const general = settings.find((r) => r.feed === "general");
  const rankings = settings.find((r) => r.feed === "rankings");
  return {
    rows: [...sourceReviewRows(checks, decisions), ...discoveryReviewRows(checks, decisions), ...rankingReviewRows(rankingChecks ?? [], decisions)],
    discovery: discoverySummary(runs, effectiveLimit("general", general), eligibleCampuses, general, pending.data ?? []),
    rankingDiscovery: rankingChecks && rankingRuns ? discoverySummary(rankingRuns, effectiveLimit("rankings", rankings),
      discoveryCampuses, rankings, pending.data ?? []) : null,
    controlsError: Boolean(config.error || pending.error || !general || !rankings),
  };
}

/**
 * Catalog review counts and auto-approval settings. Null for anyone outside
 * the firm that operates the shared catalog; the database decides that.
 */
export async function getCatalogReviewConfig(): Promise<{ config: CatalogReviewConfig | null; error: boolean }> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !canManageCollegeDiscovery(ctx.role)) return { config: null, error: false };
  const { data, error } = await getDb().rpc("catalog_review_config", { p_firm: ctx.firmId, p_actor: ctx.dbUserId });
  if (error || !data) {
    console.error("Failed to load catalog review settings:", error);
    return { config: null, error: true };
  }
  return { config: data.canManage ? (data as CatalogReviewConfig) : null, error: false };
}

async function getCollegeCatalog(db: SupabaseClient, ctx: ActorContext, ids?: string[]) {
  // One small lookup alongside the paged catalog. Never fetch an external
  // page, or make a database request per result, during a student search.
  const [catalog, byUnit] = await Promise.all([
    readCollegeCatalog((from, to, options) => {
      const query = db.from("colleges").select(CATALOG_COLUMNS, options);
      if (ids) query.in("id", ids);
      return query.order("name").order("id").range(from, to);
    }),
    universityFacts(ctx.firmId, ctx.dbUserId),
  ]);
  return catalog.map((college) => ({ ...college, officialFacts: byUnit.get(college.scorecard_id) }));
}

type CatalogCollege = Awaited<ReturnType<typeof getCollegeCatalog>>[number];
type CollegeFit = ReturnType<typeof scoreCollegeWithListProfile>;

function exploreCard(college: CatalogCollege, fit?: CollegeFit) {
  return {
    id: college.id as string,
    name: college.name as string,
    city: college.city as string | null,
    state_region: college.state_region as string | null,
    website_url: college.website_url as string | null,
    undergraduate_size: college.undergraduate_size as number | null,
    locale_type: college.locale_type as string | null,
    institution_type: college.institution_type as string | null,
    acceptance_rate: college.acceptance_rate as number | null,
    net_price_avg: college.net_price_avg as number | null,
    tuition_in_state: college.tuition_in_state as number | null,
    tuition_out_state: college.tuition_out_state as number | null,
    sat_avg: college.sat_avg as number | null,
    act_avg: college.act_avg as number | null,
    graduation_rate: college.graduation_rate as number | null,
    earnings_median_10yr: college.earnings_median_10yr as number | null,
    scorecard_id: college.scorecard_id as number | null,
    scorecard_synced_at: college.scorecard_synced_at as string | null,
    officialFacts: college.officialFacts,
    score: fit?.score ?? 0,
    priorities: fit?.priorities ?? [],
    factors: fit?.factors ?? [],
    fieldEvidence: fit?.fieldEvidence ?? null,
    namedByStudent: fit?.namedByStudent ?? false,
    excludedReasons: fit?.excludedReasons ?? [],
    unverifiedRequirements: fit?.unverifiedRequirements ?? [],
    fitComparisons: (fit?.fitComparisons ?? []).slice().sort((a, b) => b.points - a.points).map(({ questionKey, status, reason, importance }) =>
      ({ questionKey, status, reason, importance })
    ),
  };
}

export type ExploreCollege = ReturnType<typeof exploreCard>;

export type StudentCollegeSuggestion = {
  id: string;
  college_id: string;
  status: string;
  note: string;
  decision_note: string;
  decided_at: string | null;
  submitted_at: string;
  created_at: string;
  student_college_id: string | null;
};

const SUGGESTION_COLUMNS = "id, college_id, status, note, decision_note, decided_at, submitted_at, created_at, student_college_id";

/** A signed-in student can browse before finishing stage 1. Only completed
 * profiles get personal fit analysis and the ability to suggest a school. */
export async function getStudentExplore(search?: string, page = 1, filters: StudentFilters = {}, focus?: BalanceFocus) {
  return loadStudentExplore(search, page, filters, { focus });
}

type SimilarRequest = { similar: true; field?: string };

/** Keep normal profiles and comparisons limited to their requested IDs.
 * Only an explicit request on a single profile needs the wider catalog. */
export async function getStudentResearch(ids: string[], options?: SimilarRequest) {
  if (options && ids.length !== 1) return null;
  if (!ids.length || ids.length > 4 || !ids.every((id) => UUID_RE.test(id))) return null;
  const normalized = ids.map((id) => id.toLowerCase());
  if (new Set(normalized).size !== ids.length) return null;
  const data = await loadStudentExplore("", 1, {}, { research: { ids: normalized, options } });
  if (!data || data.results.length !== ids.length) return null;
  const schools = new Map(data.results.map((c) => [c.id, c]));
  if (!normalized.every((id) => schools.has(id))) return null;
  return {
    unlocked: data.unlocked,
    hasWrittenDealbreakers: data.hasWrittenDealbreakers,
    alternatives: data.alternatives,
    schools: normalized.map((id) => ({
      college: schools.get(id)!,
      entry: data.listedByCollege[id],
      saved: data.savedCollegeIds.includes(id),
      suggestion: data.suggestions.find((s) => s.college_id === id),
    })),
  };
}

async function loadStudentExplore(
  search: string | undefined, page: number, filters: StudentFilters,
  { research, focus }: { research?: { ids: string[]; options?: SimilarRequest }; focus?: BalanceFocus },
) {
  const ctx = await resolveUserAndFirm();
  if (!ctx || ctx.role !== "student") return null;
  const db = getDb();
  let studentId: string;
  try {
    studentId = await requireOwnStudent(db, ctx);
  } catch {
    return null;
  }
  const answersResult = await db
    .from("student_interview_answers")
    .select("id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,discussion_requested,answer,state,audience,revision,updated_at")
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .eq("respondent_user_id", ctx.dbUserId)
    .eq("respondent_kind", "student");
  if (answersResult.error) throw new Error("Unable to load your interview answers");
  const answers = (answersResult.data ?? []) as InterviewAnswer[];

  const unlocked = await hasFinishedListStage(db, ctx.firmId, studentId, ctx.dbUserId);
  const browsing = search !== undefined;
  const term = Array.from(search?.trim() ?? "").slice(0, 150).join("");
  const studentProfile = () => db.from("students")
    .select("family_id, student_profiles(sat_score, act_score, geographic_preferences, financial_aid_needed, target_school_type)")
    .eq("firm_id", ctx.firmId).eq("id", studentId).maybeSingle();
  const [studentRow, listed, suggestions, catalog, bookmarks] = await Promise.all([
    unlocked ? studentProfile() : null,
    // Page exclusions as well as candidates. A row cap must never bring a
    // removed college or a previous counselor request back into a shortlist.
    readCollegeCatalog((from, to, options) => db.from("student_colleges")
      .select("id, college_id, status", options).eq("firm_id", ctx.firmId).eq("student_id", studentId)
      .order("id").range(from, to)),
    unlocked ? readCollegeCatalog((from, to, options) => db.from("student_college_suggestions")
      .select(SUGGESTION_COLUMNS, options)
      .eq("firm_id", ctx.firmId)
      .eq("student_id", studentId)
      .order("submitted_at", { ascending: false }).order("id").range(from, to)) : [],
    unlocked || browsing ? getCollegeCatalog(db, ctx, research?.options ? undefined : research?.ids) : [],
    // Explore only needs the saved state. Never prefill a shared message from a private note.
    readCollegeCatalog((from, to, options) => db.from("student_saved_colleges")
      .select("college_id", options)
      .eq("firm_id", ctx.firmId).eq("student_id", studentId).eq("user_id", ctx.dbUserId)
      .order("college_id").range(from, to)),
  ]);
  if (studentRow?.error) throw new Error("Unable to load college suggestions");
  const profileRaw = studentRow?.data?.student_profiles;
  const profile = (Array.isArray(profileRaw) ? profileRaw[0] : profileRaw) ?? null;
  let homeState: string | null = null;
  if (studentRow?.data?.family_id) {
    const family = await db.from("families").select("state_region").eq("firm_id", ctx.firmId).eq("id", studentRow.data.family_id).maybeSingle();
    if (family.error) throw new Error("Unable to load your home state");
    homeState = family.data?.state_region ?? null;
  }

  const list = listProfile(unlocked ? answers : []);
  // A written note alone gives us nothing to match against the catalog.
  const hasListAnswers = Object.values(list.answers).some((answer) => answer.options.length > 0);
  const listedIds = new Set(listed.map((r) => r.college_id as string));
  const requests = suggestions as StudentCollegeSuggestion[];
  const requestedIds = new Set(requests.map((row) => row.college_id));
  const card = (college: CatalogCollege) => exploreCard(college,
    hasListAnswers ? scoreCollegeWithListProfile(profile, college, list, homeState, college.officialFacts) : undefined
  );
  // Search pages score only visible rows. Recommendations must consider every
  // eligible campus before selecting the first twelve.
  const matches = catalogPage(research
    ? catalog.filter((college) => research.ids.includes(college.id))
    : browsing ? searchColleges(catalog, term).filter((college) => matchesFilters(college, filters)) : [], page);
  const announcements = await universityRankingLinks(db, ctx, research ? matches.results.map((c) => c.scorecard_id) : []);
  const results = matches.results.map((c) => ({ ...card(c), rankingLinks: announcements.get(c.scorecard_id) }));
  const savedCollegeIds = bookmarks.map((row) => row.college_id as string);
  const known = new Set([...savedCollegeIds, ...listedIds, ...requestedIds]);
  const alternatives = research?.options && results.length === 1
    ? similarColleges(results[0], catalog
        .filter((c) => c.id !== results[0].id && c.scorecard_synced_at && !known.has(c.id))
        .map(card), research.options.field, homeState)
    : [];
  // A balance link is for discovering new options. Require evidence from
  // an actual answer or a related degree, not just a positive test or
  // graduation-rate signal. Filter before ranking the full eligible pool.
  const candidates = hasListAnswers && !browsing ? catalog.filter((c) =>
    c.scorecard_synced_at && (focus
      ? !known.has(c.id) && inAdmitRateRange(c.acceptance_rate, focus)
      : !listedIds.has(c.id))
  ).map(card) : [];
  const picks = selectRecommendations(focus ? candidates.filter((c) =>
    !c.namedByStudent && (c.fieldEvidence || c.fitComparisons.some((comparison) => comparison.status === "match"))
  ) : candidates, 12);
  return {
    unlocked,
    answeredCount: answers.filter((a) => LIST_STAGE_KEYS.has(a.question_key) && !answerIsOutdated(a) && a.state !== "deferred").length,
    totalCount: LIST_STAGE_KEYS.size,
    hasListAnswers,
    hasWrittenDealbreakers: list.hasWrittenDealbreakers,
    // Keep the scorer's order. Each card discloses its own open questions.
    suggested: picks,
    browsing,
    search: term,
    ...matches,
    results,
    alternatives,
    suggestions: requests,
    collegeNames: Object.fromEntries(catalog.filter((c) => requestedIds.has(c.id)).map((c) => [c.id, c.name])),
    listedByCollege: Object.fromEntries(listed.map((row) => [
      row.college_id, { id: row.id as string, removed: row.status === "removed" },
    ])),
    savedCollegeIds,
  };
}

/** Whether the signed-in student has finished interview stage 1 (dashboard banner). */
export async function getStudentListStageFinished(): Promise<boolean | null> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || ctx.role !== "student") return null;
  const db = getDb();
  try {
    const studentId = await requireOwnStudent(db, ctx);
    return await hasFinishedListStage(db, ctx.firmId, studentId, ctx.dbUserId);
  } catch {
    return null;
  }
}

export type SuggestionHistory = Pick<StudentCollegeSuggestion,
  "id" | "submitted_at" | "status" | "note" | "decision_note" | "decided_at"
> & { resolved_at: string };

export type CollegeSuggestionThread = StudentCollegeSuggestion & {
  college: CollegeSummary | null;
  history: SuggestionHistory[];
};
export type StaffCollegeSuggestion = CollegeSuggestionThread;

// Callers resolve the linked student or authorize staff first. This read
// contains only notes sent to the counselor and replies, never private notes.
async function suggestionThreads(db: SupabaseClient, firmId: string, studentId: string, includeWithdrawn: boolean) {
  const rows = await readCollegeCatalog((from, to, options) => {
    let query = db.from("student_college_suggestions")
      .select(`${SUGGESTION_COLUMNS}, colleges(id, name, city, state_region, website_url),
        history:student_college_suggestion_history(id, submitted_at, resolved_at, status, note, decision_note, decided_at)`, options)
      .eq("firm_id", firmId).eq("student_id", studentId)
      .eq("history.firm_id", firmId).eq("history.student_id", studentId);
    if (!includeWithdrawn) query = query.neq("status", "withdrawn");
    return query.order("updated_at", { ascending: false }).order("id")
      .order("archived_at", { referencedTable: "history", ascending: false }).range(from, to);
  });
  return rows.map(({ colleges, ...rest }): CollegeSuggestionThread => {
    const college = (Array.isArray(colleges) ? colleges[0] : colleges) ?? null;
    return { ...rest, college } as CollegeSuggestionThread;
  });
}

/**
 * A student's college suggestions for the staff college list page. Staff with
 * access to the student read them; canDecide says whether this person may add
 * or decline (owner, admin, assigned counselor).
 */
export async function getStudentCollegeSuggestions(studentId: string): Promise<{ suggestions: StaffCollegeSuggestion[]; canDecide: boolean }> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return { suggestions: [], canDecide: false };
  const db = getDb();
  try {
    await requireStudentAccess(db, ctx, studentId);
  } catch {
    return { suggestions: [], canDecide: false };
  }
  return {
    suggestions: await suggestionThreads(db, ctx.firmId, studentId, false),
    canDecide: canDecideCollegeSuggestions(ctx.role),
  };
}

/**
 * Cross-student list-balance report (fix plan 10.8): every active student's
 * list classified reach/target/likely, with imbalance warnings. Staff-only;
 * scoped staff see only their assigned students.
 */
export async function getListBalanceReport() {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];
  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();
  let query = db
    .from("students")
    .select(
      `id, first_name, last_name, graduation_year,
       student_profiles(sat_score, act_score),
       student_colleges(
         id, category,
         colleges(acceptance_rate, sat_avg, act_avg)
       )`
    )
    .eq("firm_id", ctx.firmId)
    .eq("status", "active")
    .order("graduation_year", { ascending: true });
  if (scopedIds !== null) query = query.in("id", scopedIds);

  const { data, error } = await query;
  if (error) {
    console.error("Failed to fetch list balance report:", error);
    return [];
  }

  return (data ?? []).map((s) => {
    const profile = (
      Array.isArray(s.student_profiles)
        ? s.student_profiles[0]
        : s.student_profiles
    ) as { sat_score: number | null; act_score: number | null } | null;
    const listRows = (
      ((s as Record<string, unknown>).student_colleges as Array<{
        id: string;
        category: string;
        colleges:
          | { acceptance_rate: number | null; sat_avg: number | null; act_avg: number | null }
          | { acceptance_rate: number | null; sat_avg: number | null; act_avg: number | null }[]
          | null;
      }>) ?? []
    );
    const odds = listRows.map((row) => {
      const college = Array.isArray(row.colleges)
        ? row.colleges[0]
        : row.colleges;
      return college ? classifyAdmissionOdds(profile, college) : null;
    });
    return {
      student_id: s.id,
      student_name: `${s.first_name} ${s.last_name}`,
      graduation_year: s.graduation_year,
      list_size: listRows.length,
      balance: computeListBalance(odds),
    };
  });
}

// ---------------------------------------------------------------------------
// College Research Notes
// ---------------------------------------------------------------------------
export async function getCollegeResearchNotes(collegeId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const db = getDb();

  // Get all student_college entries for this college
  const { data: studentColleges } = await db
    .from("student_colleges")
    .select("id")
    .eq("college_id", collegeId)
    .eq("firm_id", ctx.firmId);

  if (!studentColleges || studentColleges.length === 0) return [];

  const scIds = studentColleges.map((sc) => sc.id);

  const { data: notes } = await db
    .from("notes")
    .select(
      `id, title, body, note_type, created_at,
       users:created_by_user_id(first_name, last_name),
       student_colleges!inner(
         students(first_name, last_name)
       )`
    )
    .eq("firm_id", ctx.firmId)
    .in("student_college_id", scIds)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(20);

  return (notes ?? []).map((n) => {
    const author = (n as Record<string, unknown>).users as
      | { first_name: string; last_name: string }
      | undefined;
    const sc = (n as Record<string, unknown>).student_colleges as
      | { students: { first_name: string; last_name: string } | null }
      | undefined;
    return {
      id: n.id,
      title: n.title,
      body: n.body,
      note_type: n.note_type,
      created_at: n.created_at,
      author_name: author ? `${author.first_name} ${author.last_name}` : "Unknown",
      student_name: sc?.students
        ? `${sc.students.first_name} ${sc.students.last_name}`
        : null,
    };
  });
}

// ---------------------------------------------------------------------------
// College Fit Analysis
// ---------------------------------------------------------------------------
export async function getCollegeFitAnalysis(collegeId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { college: null, students: [] };

  const db = getDb();

  const { data: college } = await db
    .from("colleges")
    .select("*")
    .eq("id", collegeId)
    .single();

  if (!college) return { college: null, students: [] };

  // Get students who have this college on their list
  const { data: studentColleges } = await db
    .from("student_colleges")
    .select(
      `id, category, counselor_fit_rating,
       students(id, first_name, last_name, gpa_unweighted, gpa_weighted,
                student_profiles(sat_score, act_score, financial_aid_needed, geographic_preferences))`
    )
    .eq("college_id", collegeId)
    .eq("firm_id", ctx.firmId);

  if (!studentColleges) return { college, students: [] };

  const analyzed = studentColleges.map((sc) => {
    const student = (sc as Record<string, unknown>).students as {
      id: string;
      first_name: string;
      last_name: string;
      gpa_unweighted: number | null;
      gpa_weighted: number | null;
      student_profiles:
        | {
            sat_score: number | null;
            act_score: number | null;
            financial_aid_needed: boolean | null;
            geographic_preferences: string[] | null;
          }
        | { sat_score: number | null; act_score: number | null; financial_aid_needed: boolean | null; geographic_preferences: string[] | null }[]
        | null;
    } | null;

    if (!student) return null;

    const profile = Array.isArray(student.student_profiles)
      ? student.student_profiles[0]
      : student.student_profiles;

    const dimensions: { label: string; score: "strong" | "moderate" | "weak" | "unknown"; detail: string }[] = [];

    // Academic fit (SAT)
    const studentSAT = profile?.sat_score ?? null;
    const collegeSAT = college.sat_avg as number | null;
    if (studentSAT && collegeSAT) {
      const diff = studentSAT - collegeSAT;
      if (diff >= -30) dimensions.push({ label: "SAT", score: "strong", detail: `${studentSAT} vs avg ${collegeSAT}` });
      else if (diff >= -100) dimensions.push({ label: "SAT", score: "moderate", detail: `${studentSAT} vs avg ${collegeSAT}` });
      else dimensions.push({ label: "SAT", score: "weak", detail: `${studentSAT} vs avg ${collegeSAT}` });
    } else {
      dimensions.push({ label: "SAT", score: "unknown", detail: "Missing data" });
    }

    // Academic fit (ACT)
    const studentACT = profile?.act_score ?? null;
    const collegeACT = college.act_avg as number | null;
    if (studentACT && collegeACT) {
      const diff = studentACT - collegeACT;
      if (diff >= -1) dimensions.push({ label: "ACT", score: "strong", detail: `${studentACT} vs avg ${collegeACT}` });
      else if (diff >= -3) dimensions.push({ label: "ACT", score: "moderate", detail: `${studentACT} vs avg ${collegeACT}` });
      else dimensions.push({ label: "ACT", score: "weak", detail: `${studentACT} vs avg ${collegeACT}` });
    } else {
      dimensions.push({ label: "ACT", score: "unknown", detail: "Missing data" });
    }

    // Selectivity fit
    const acceptRate = college.acceptance_rate as number | null;
    if (acceptRate != null) {
      if (acceptRate >= 0.5) dimensions.push({ label: "Selectivity", score: "strong", detail: `${(acceptRate * 100).toFixed(0)}% acceptance rate` });
      else if (acceptRate >= 0.25) dimensions.push({ label: "Selectivity", score: "moderate", detail: `${(acceptRate * 100).toFixed(0)}% acceptance rate` });
      else dimensions.push({ label: "Selectivity", score: "weak", detail: `${(acceptRate * 100).toFixed(0)}% acceptance rate` });
    }

    // Financial fit
    const needsAid = profile?.financial_aid_needed ?? null;
    const netPrice = college.net_price_avg as number | null;
    if (netPrice != null) {
      if (needsAid && netPrice < 20000) dimensions.push({ label: "Affordability", score: "strong", detail: `Net price $${netPrice.toLocaleString()}` });
      else if (netPrice < 35000) dimensions.push({ label: "Affordability", score: "moderate", detail: `Net price $${netPrice.toLocaleString()}` });
      else dimensions.push({ label: "Affordability", score: needsAid ? "weak" : "moderate", detail: `Net price $${netPrice.toLocaleString()}` });
    }

    // Geographic fit
    const geoPrefs = (profile?.geographic_preferences ?? []) as string[];
    const collegeState = college.state_region as string | null;
    if (geoPrefs.length > 0 && collegeState) {
      const matches = geoPrefs.some(
        (p: string) => p.toLowerCase() === collegeState.toLowerCase()
      );
      dimensions.push({
        label: "Location",
        score: matches ? "strong" : "moderate",
        detail: matches ? `${collegeState} matches preferences` : `${collegeState} not in preferences`,
      });
    }

    return {
      student_college_id: sc.id,
      student_id: student.id,
      student_name: `${student.first_name} ${student.last_name}`,
      category: sc.category,
      counselor_fit_rating: sc.counselor_fit_rating,
      dimensions,
    };
  }).filter(Boolean);

  return { college, students: analyzed };
}

// ---------------------------------------------------------------------------
// Bulk Sync Status
// ---------------------------------------------------------------------------
export async function getBulkSyncStatus() {
  try {
    const db = getDb();

    const { data, error } = await db
      .from("audit_events")
      .select("action_type, metadata_json, created_at")
      .eq("entity_type", "scorecard_sync")
      .order("created_at", { ascending: false })
      .limit(1);

    if (error) {
      console.error("Failed to fetch bulk sync status:", error);
      return null;
    }

    const row = data?.[0];
    if (!row) return null;

    return {
      action: row.action_type as string,
      metadata: (row.metadata_json ?? {}) as Record<string, unknown>,
      created_at: row.created_at as string,
    };
  } catch (e) {
    console.error("getBulkSyncStatus error:", e);
    return null;
  }
}

export async function getUnsyncedCollegeCount() {
  try {
    const db = getDb();

    const [unsyncedResult, totalResult, staleResult] = await Promise.all([
      db
        .from("colleges")
        .select("id", { count: "exact", head: true })
        .is("scorecard_synced_at", null),
      db
        .from("colleges")
        .select("id", { count: "exact", head: true }),
      db
        .from("colleges")
        .select("id", { count: "exact", head: true })
        .lt(
          "scorecard_synced_at",
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
        ),
    ]);

    return {
      unsynced: unsyncedResult.count ?? 0,
      total: totalResult.count ?? 0,
      stale: staleResult.count ?? 0,
    };
  } catch (e) {
    console.error("getUnsyncedCollegeCount error:", e);
    return { unsynced: 0, total: 0, stale: 0 };
  }
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------
export async function getTasks(filters?: {
  search?: string;
  status?: string;
  view?: "my" | "team" | "student";
  work?: "workflow-week";
  /** Pin to one student (the student workspace's Tasks page, 13.0). */
  studentId?: string;
  /** Pin to one household's students (the family workspace's Tasks page). */
  familyId?: string;
}) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);

  const familyStudentIds = filters?.familyId
    ? await getFamilyStudentIds(ctx.firmId, filters.familyId)
    : null;
  if (familyStudentIds !== null && familyStudentIds.length === 0) return [];

  const db = getDb();
  const hiddenCoachTasks=await hiddenCoachingTaskIds(db,ctx);

  let query = coachingTaskScope(db
    .from("tasks")
    .select(
      `id, title, description, task_type, status, completion_mode, dependency_blocked, needs_attention, priority, visibility_scope,
       due_at, due_on, due_timezone, completed_at, created_at, owner_role, owner_pending, recurring_template_id, occurrence_on,
       assigned_user:assigned_user_id(id, first_name, last_name),
       students(id, first_name, last_name),
       student_workflow_steps!student_workflow_steps_linked_task_id_fkey(id, student_workflows!inner(firm_id, status))`
    ),hiddenCoachTasks)
    .eq("firm_id", ctx.firmId)
    .is("archived_at", null)
    .order("due_at", { ascending: true, nullsFirst: false });

  if (scopedIds !== null) {
    const ownFirmTask = `and(student_id.is.null,or(assigned_user_id.eq.${ctx.dbUserId},created_by_user_id.eq.${ctx.dbUserId}))`;
    query = query.or(scopedIds.length ? `student_id.in.(${scopedIds.join(",")}),${ownFirmTask}` : ownFirmTask);
  }
  if (filters?.studentId) {
    query = query.eq("student_id", filters.studentId);
  }
  if (familyStudentIds !== null) {
    query = query.in("student_id", familyStudentIds);
  }
  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  if (filters?.work === "workflow-week") {
    const { data: firm, error: firmError } = await db.from("firms").select("timezone").eq("id", ctx.firmId).single();
    if (firmError) throw new Error("Unable to load task calendar");
    const bounds = workflowWeekBounds(Date.now(), firm?.timezone || "America/New_York");
    query = query.not("student_workflow_steps", "is", null).eq("student_workflow_steps.student_workflows.firm_id", ctx.firmId)
      .in("student_workflow_steps.student_workflows.status", ["not_started", "in_progress"])
      .eq("assigned_user_id", ctx.dbUserId).eq("owner_pending", false)
      .in("status", ["pending", "in_progress", "changes_requested"])
      .eq("dependency_blocked", false).eq("needs_attention", false)
      .gte("due_at", bounds.start).lt("due_at", bounds.end);
  }
  if (filters?.view === "my") {
    query = query.eq("assigned_user_id", ctx.dbUserId);
  } else if (filters?.view === "student") {
    query = query.not("student_id", "is", null);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch tasks:", error);
    return [];
  }

  let results = (data ?? []).map((t) => {
    const assigned = (t as Record<string, unknown>).assigned_user as
      | { id: string; first_name: string; last_name: string }
      | undefined;
    const student = (t as Record<string, unknown>).students as
      | { id: string; first_name: string; last_name: string }
      | undefined;
    return {
      id: t.id,
      title: t.title,
      description: t.description as string | null,
      task_type: t.task_type,
      completion_mode: t.completion_mode as string,
      dependency_blocked: t.dependency_blocked as boolean,
      needs_attention: t.needs_attention as boolean,
      status: t.status,
      priority: t.priority,
      visibility_scope: t.visibility_scope,
      due_at: t.due_at,
      due_on: t.due_on, due_timezone:t.due_timezone,
      completed_at: t.completed_at,
      created_at: t.created_at,
      owner_pending: t.owner_pending as boolean,
      owner_role: t.owner_role as string | null,
      assigned_to: assigned
        ? `${assigned.first_name} ${assigned.last_name}`
        : null,
      assigned_user_id: assigned?.id ?? null,
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : null,
      student_id: student?.id ?? null,
      // Set by the recurring-task materializer (fix plan 13.3); the staff
      // table renders a "Recurring" badge linking back to the template.
      recurring_template_id: (t.recurring_template_id as string | null) ?? null,
      occurrence_on: (t.occurrence_on as string | null) ?? null,
    };
  });

  if (filters?.search) {
    const term = filters.search.toLowerCase();
    results = results.filter(
      (t) =>
        t.title.toLowerCase().includes(term) ||
        t.student_name?.toLowerCase().includes(term) ||
        t.assigned_to?.toLowerCase().includes(term)
    );
  }

  return results;
}

// ---------------------------------------------------------------------------
// Recurring task templates (fix plan 13.3)
// ---------------------------------------------------------------------------

export interface RecurringTaskTemplateRow {
  id: string;
  title: string;
  description: string | null;
  task_type: string;
  priority: string;
  visibility_scope: string;
  cadence: TaskCadence;
  weekday: number | null;
  day_of_month: number | null;
  starts_on: string;
  last_materialized_on: string | null;
  active: boolean;
  created_at: string;
  owner_role: string | null;
  assigned_user_id: string | null;
  assigned_to: string | null;
  student_id: string | null;
  student_name: string | null;
  /** "Weekly on Monday" / "Monthly on the 15th". */
  cadence_label: string;
  /** Next occurrence date (firm-local YYYY-MM-DD) after today; null when paused. */
  next_occurrence_on: string | null;
}

/**
 * Staff-only list of live templates, assignment-scoped like getTasks: a
 * scoped counselor sees templates for their assigned students plus any
 * firm-level (no student) template they created or are assigned to.
 * Portals never call this — they only see the generated tasks.
 */
export async function getRecurringTaskTemplates(filters?: {
  studentId?: string;
  familyId?: string;
}): Promise<RecurringTaskTemplateRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  const familyStudentIds = filters?.familyId
    ? await getFamilyStudentIds(ctx.firmId, filters.familyId)
    : null;
  if (familyStudentIds !== null && familyStudentIds.length === 0) return [];

  const db = getDb();
  const [{ data: firm }, templatesResult] = await Promise.all([
    db.from("firms").select("timezone").eq("id", ctx.firmId).maybeSingle(),
    (() => {
      let query = db
        .from("recurring_task_templates")
        .select(
          `id, title, description, task_type, priority, visibility_scope, owner_role, cadence,
           weekday, day_of_month, starts_on, last_materialized_on, active, created_at,
           assigned_user:assigned_user_id(id, first_name, last_name),
           students(id, first_name, last_name)`
        )
        .eq("firm_id", ctx.firmId)
        .is("archived_at", null)
        .order("active", { ascending: false })
        .order("created_at", { ascending: false });
      if (scopedIds !== null) {
        // UUIDs only (assignment rows), safe inside a PostgREST filter string.
        const own = `assigned_user_id.eq.${ctx.dbUserId},created_by_user_id.eq.${ctx.dbUserId}`;
        query =
          scopedIds.length > 0
            ? query.or(`student_id.in.(${scopedIds.join(",")}),and(student_id.is.null,or(${own}))`)
            : query.or(`and(student_id.is.null,or(${own}))`);
      }
      if (filters?.studentId) query = query.eq("student_id", filters.studentId);
      if (familyStudentIds !== null) query = query.in("student_id", familyStudentIds);
      return query;
    })(),
  ]);

  assertNoQueryError(templatesResult.error, "getRecurringTaskTemplates");
  const timezone = (firm?.timezone as string | undefined) || "America/New_York";
  const today = firmTodayIso(Date.now(), timezone);

  return (templatesResult.data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const assigned = r.assigned_user as
      | { id: string; first_name: string; last_name: string }
      | null;
    const student = r.students as
      | { id: string; first_name: string; last_name: string }
      | null;
    const rule = {
      cadence: r.cadence as TaskCadence,
      weekday: (r.weekday as number | null) ?? null,
      day_of_month: (r.day_of_month as number | null) ?? null,
    };
    const active = Boolean(r.active);
    const startsOn = String(r.starts_on);
    const lastOn = (r.last_materialized_on as string | null) ?? null;
    return {
      id: String(r.id),
      title: String(r.title),
      description: (r.description as string | null) ?? null,
      task_type: String(r.task_type),
      priority: String(r.priority),
      visibility_scope: String(r.visibility_scope),
      cadence: rule.cadence,
      weekday: rule.weekday,
      day_of_month: rule.day_of_month,
      starts_on: startsOn,
      last_materialized_on: lastOn,
      active,
      created_at: String(r.created_at),
      owner_role: r.owner_role as string | null,
      assigned_user_id: assigned?.id ?? null,
      assigned_to: assigned ? `${assigned.first_name} ${assigned.last_name}` : null,
      student_id: student?.id ?? null,
      student_name: student ? `${student.first_name} ${student.last_name}` : null,
      cadence_label: describeRecurrence(rule),
      next_occurrence_on: active
        ? nextOccurrenceOn(rule, {
            startsOn,
            // Everything through the last materialized date already exists;
            // otherwise today itself may still be due (cron not yet run).
            after: lastOn && lastOn >= today ? lastOn : formatIsoDate(addDays(parseIsoDate(today), -1)),
          })
        : null,
    };
  });
}

export async function getStaffForSelect() {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const db = getDb();
  const { data } = await db
    .from("firm_memberships")
    .select("user_id, users:user_id(id, first_name, last_name)")
    .eq("firm_id", ctx.firmId)
    .eq("status", "active")
    .in("role", [...STAFF_ROLE_LIST]);

  return (data ?? []).map((m) => {
    const user = (m as Record<string, unknown>).users as {
      id: string;
      first_name: string;
      last_name: string;
    };
    return { id: user.id, name: `${user.first_name} ${user.last_name}` };
  });
}

// ---------------------------------------------------------------------------
// Conversations & Messages
// ---------------------------------------------------------------------------

/** Recent-activity cap for the staff inbox (fix plan 11.1). */
export const CONVERSATIONS_WINDOW = 200;

/** What a staff conversation is about: its students, else the household. */
function conversationSubject(c: Record<string, unknown>): string | null {
  const names = conversationStudents(c.conversation_students).map((s) => `${s.first_name} ${s.last_name}`);
  if (names.length > 0) return joinNames(names);
  const family = c.families as { household_name: string } | { household_name: string }[] | null;
  return (Array.isArray(family) ? family[0] : family)?.household_name ?? null;
}

export async function getConversations(): Promise<ConversationRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  const db = getDb();

  // Bound the whole-firm fetch (fix plan 11.1). The inbox is a recent-
  // activity list, not a paged table; the client shows a notice when the
  // cap is reached. Full inbox search/pagination folds into the Phase-12
  // messaging work (which also denormalizes last-message/unread so this
  // stops pulling every message of every thread).
  const inbox = (scope: string) =>
    db
      .from("conversations")
      .select(
        `id, visibility_scope, updated_at,
         conversation_students(students(first_name, last_name)),
         families(household_name),
         conversation_participants(
           user_id,
           users:user_id(first_name, last_name)
         ),
         messages(id, body, sent_at, sender_user_id,
           message_reads(user_id),
           sender:sender_user_id(first_name, last_name)
         )${scope}`
      )
      .eq("firm_id", ctx.firmId)
      .order("updated_at", { ascending: false })
      .limit(CONVERSATIONS_WINDOW);

  // Scoped staff see conversations about their assigned students, and any
  // they take part in: one about a whole family names no student at all.
  const results = await Promise.all(
    scopedIds === null
      ? [inbox("")]
      : [
          inbox(", mine:conversation_participants!inner(user_id)").eq("mine.user_id", ctx.dbUserId),
          ...(scopedIds.length > 0
            ? [inbox(", assigned:conversation_students!inner(student_id)").in("assigned.student_id", scopedIds)]
            : []),
        ]
  );
  const failed = results.find((r) => r.error);
  if (failed) {
    console.error("Failed to fetch conversations:", failed.error);
    return [];
  }
  type InboxRow = { id: string; visibility_scope: string; updated_at: string } & Record<string, unknown>;
  const byId = new Map(
    results.flatMap((r) => (r.data ?? []) as unknown as InboxRow[]).map((c) => [c.id, c])
  );
  const data = [...byId.values()]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, CONVERSATIONS_WINDOW);

  return data.map((c) => {
    const participants = (
      (c as Record<string, unknown>).conversation_participants as Array<{
        user_id: string;
        users: { first_name: string; last_name: string };
      }>
    ) ?? [];
    const messages = (
      (c as Record<string, unknown>).messages as Array<{
        id: string;
        body: string;
        sent_at: string;
        sender_user_id: string;
        message_reads: Array<{ user_id: string }> | null;
        sender: { first_name: string; last_name: string };
      }>
    ) ?? [];

    const sorted = [...messages].sort(
      (a, b) => new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime()
    );
    const latest = sorted[0] ?? null;
    const unreadCount = messages.filter(
      (m) =>
        m.sender_user_id !== ctx.dbUserId &&
        !(m.message_reads ?? []).some((r) => r.user_id === ctx.dbUserId)
    ).length;

    return {
      id: c.id,
      audience: c.visibility_scope,
      subject: conversationSubject(c),
      people: participants
        .filter((p) => p.user_id !== ctx.dbUserId)
        .map((p) => `${p.users.first_name} ${p.users.last_name}`),
      latest: latest
        ? {
            body: latest.body,
            senderName: latest.sender.first_name,
            isMine: latest.sender_user_id === ctx.dbUserId,
            sentAt: latest.sent_at,
          }
        : null,
      unreadCount,
    };
  });
}

export async function getConversationMessages(conversationId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();

  const { data: conv } = await db
    .from("conversations")
    .select(
      `id, conversation_type, visibility_scope,
       family_id, families(household_name),
       conversation_students(student_id, students(first_name, last_name)),
       conversation_participants(
         user_id,
         users:user_id(id, first_name, last_name)
       )`
    )
    .eq("id", conversationId)
    .eq("firm_id", ctx.firmId)
    .single();

  if (!conv) return null;

  const participantRows = (conv as Record<string, unknown>)
    .conversation_participants as Array<{ user_id: string }> | null;
  const isParticipant = (participantRows ?? []).some(
    (row) => row.user_id === ctx.dbUserId
  );
  if (!isStaffRole(ctx.role) && !isParticipant) return null;

  const { data: messages } = await db
    .from("messages")
    .select(
      `id, body, sent_at, edited_at,
       sender:sender_user_id(id, first_name, last_name),
       message_attachments(document_id, documents(id, title))`
    )
    .eq("conversation_id", conversationId)
    .is("deleted_at", null)
    .order("sent_at", { ascending: true });

  // Portal readers title a conversation by its people, never by the subject.
  const staff = isStaffRole(ctx.role);
  const about = (conv as Record<string, unknown>).conversation_students as { student_id: string }[];
  const participants = (
    (conv as Record<string, unknown>).conversation_participants as Array<{
      user_id: string;
      users: { id: string; first_name: string; last_name: string };
    }>
  ) ?? [];

  return {
    id: conv.id,
    conversation_type: conv.conversation_type,
    visibility_scope: conv.visibility_scope,
    subject: staff ? conversationSubject(conv) : null,
    subject_href: !staff
      ? null
      : about.length === 1
        ? `/students/${about[0].student_id}`
        : conv.family_id
          ? `/families/${conv.family_id}`
          : null,
    participants: participants.map((p) => ({
      id: p.users.id,
      name: `${p.users.first_name} ${p.users.last_name}`,
    })),
    messages: (messages ?? []).map((m) => {
      const sender = (m as Record<string, unknown>).sender as {
        id: string;
        first_name: string;
        last_name: string;
      };
      const attachments = (
        ((m as Record<string, unknown>).message_attachments as Array<{
          document_id: string;
          documents: { id: string; title: string } | { id: string; title: string }[] | null;
        }>) ?? []
      )
        .map((a) => {
          const doc = Array.isArray(a.documents) ? a.documents[0] : a.documents;
          return doc ? { id: doc.id, title: doc.title } : null;
        })
        .filter((a): a is { id: string; title: string } => a !== null);
      return {
        id: m.id,
        body: m.body,
        sent_at: m.sent_at,
        edited_at: m.edited_at,
        sender_id: sender.id,
        sender_name: `${sender.first_name} ${sender.last_name}`,
        is_mine: sender.id === ctx.dbUserId,
        attachments,
      };
    }),
    current_user_id: ctx.dbUserId,
  };
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------
export async function getDocuments(filters?: {
  search?: string;
  category?: string;
  page?: number;
  sort?: ListSort;
  /** Pin to one student (the student workspace's Documents page, 13.0). */
  studentId?: string;
  /**
   * Pin to one household (the family workspace's Documents page): documents
   * filed against the family itself or against any of its students.
   */
  familyId?: string;
}): Promise<Paginated<{
  id: string;
  title: string;
  category: string;
  mime_type: string;
  file_size_bytes: number | null;
  storage_key: string;
  visibility_scope: string;
  created_at: string;
  student_name: string | null;
  uploaded_by: string;
}>> {
  const page = resolvePage(filters?.page);
  const ctx = await resolveUserAndFirm();
  if (!ctx) return EMPTY_PAGE(page);

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return EMPTY_PAGE(page);

  const db = getDb();
  const { from, to } = pageBounds(page, LIST_PAGE_SIZE);
  const asc = filters?.sort?.dir === "asc";

  let query = db
    .from("documents")
    .select(
      `id, title, category, mime_type, file_size_bytes, storage_key,
       visibility_scope, created_at,
       students(id, first_name, last_name),
       uploader:uploaded_by_user_id(first_name, last_name)`,
      { count: "exact" }
    )
    .eq("firm_id", ctx.firmId)
    .is("archived_at", null);
  if (filters?.studentId) {
    query = query.eq("student_id", filters.studentId);
  }
  if (filters?.familyId) {
    const ids = await getFamilyStudentIds(ctx.firmId, filters.familyId);
    // ids are DB-sourced UUIDs and familyId passed getFamilyStudentIds'
    // UUID check whenever ids is non-empty, so the `or` string carries no
    // user text.
    query = ids.length
      ? query.or(
          `family_id.eq.${filters.familyId},student_id.in.(${ids.join(",")})`
        )
      : query.eq("family_id", filters.familyId);
  }

  // Server-side sort over real DB columns (student_name/uploaded_by are
  // derived join fields and are not sortable). Default: newest first.
  if (filters?.sort?.key === "title") {
    query = query.order("title", { ascending: asc });
  } else if (filters?.sort?.key === "category") {
    query = query.order("category", { ascending: asc });
  } else {
    query = query.order("created_at", {
      ascending: filters?.sort?.key === "created_at" ? asc : false,
    });
  }

  if (scopedIds !== null) {
    query = query.in("student_id", scopedIds);
  }
  if (filters?.category) {
    query = query.eq("category", filters.category);
  }

  // Search moves into the DB so pagination + count stay correct. Title match
  // plus student-name match, the latter resolved to student ids first so the
  // cross-field search survives (it used to filter the fetched page in JS).
  if (filters?.search) {
    const term = filters.search.replace(/[%,()]/g, " ").trim();
    if (term) {
      const { data: matchedStudents } = await db
        .from("students")
        .select("id")
        .eq("firm_id", ctx.firmId)
        .or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%`);
      const ids = (matchedStudents ?? []).map((s) => s.id);
      const clauses = [`title.ilike.%${term}%`];
      if (ids.length > 0) clauses.push(`student_id.in.(${ids.join(",")})`);
      query = query.or(clauses.join(","));
    }
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    console.error("Failed to fetch documents:", error);
    return EMPTY_PAGE(page);
  }

  const rows = (data ?? []).map((d) => {
    const student = (d as Record<string, unknown>).students as
      | { id: string; first_name: string; last_name: string }
      | undefined;
    const uploader = (d as Record<string, unknown>).uploader as
      | { first_name: string; last_name: string }
      | undefined;
    return {
      id: d.id,
      title: d.title,
      category: d.category,
      mime_type: d.mime_type,
      file_size_bytes: d.file_size_bytes as number | null,
      storage_key: d.storage_key,
      visibility_scope: d.visibility_scope,
      created_at: d.created_at,
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : null,
      uploaded_by: uploader
        ? `${uploader.first_name} ${uploader.last_name}`
        : "Unknown",
    };
  });

  return { rows, total: count ?? rows.length, page, pageSize: LIST_PAGE_SIZE };
}

// ---------------------------------------------------------------------------
// Document requests + version history (fix plan 10.5)
// ---------------------------------------------------------------------------

export interface DocumentRequestRow {
  id: string;
  title: string;
  category: string;
  note: string | null;
  due_at: string | null;
  status: string;
  created_at: string;
  fulfilled_at: string | null;
  student_id: string | null;
  student_name: string | null;
  requested_by: string;
}

function mapDocumentRequestRows(
  data: Record<string, unknown>[] | null
): DocumentRequestRow[] {
  return (data ?? []).map((r) => {
    const student = (Array.isArray(r.students) ? r.students[0] : r.students) as
      | { id: string; first_name: string; last_name: string }
      | null;
    const requester = (
      Array.isArray(r.requester) ? r.requester[0] : r.requester
    ) as { first_name: string; last_name: string } | null;
    return {
      id: r.id as string,
      title: r.title as string,
      category: r.category as string,
      note: r.note as string | null,
      due_at: r.due_at as string | null,
      status: r.status as string,
      created_at: r.created_at as string,
      fulfilled_at: r.fulfilled_at as string | null,
      student_id: r.student_id as string | null,
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : null,
      requested_by: requester
        ? `${requester.first_name} ${requester.last_name}`
        : "Staff",
    };
  });
}

const DOCUMENT_REQUEST_SELECT = `id, title, category, note, due_at, status,
  created_at, fulfilled_at, student_id,
  students(id, first_name, last_name),
  requester:requested_by_user_id(first_name, last_name)`;

/** Staff view: the firm's document requests, open ones first. */
export async function getDocumentRequests(filters?: {
  /** Pin to one student (the student workspace's Documents page, 13.0). */
  studentId?: string;
  /** Pin to one household's students (the family workspace's Documents page). */
  familyId?: string;
}): Promise<DocumentRequestRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const familyStudentIds = filters?.familyId
    ? await getFamilyStudentIds(ctx.firmId, filters.familyId)
    : null;
  if (familyStudentIds !== null && familyStudentIds.length === 0) return [];

  const db = getDb();
  let query = db
    .from("document_requests")
    .select(DOCUMENT_REQUEST_SELECT)
    .eq("firm_id", ctx.firmId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (scopedIds !== null) query = query.in("student_id", scopedIds);
  if (filters?.studentId) query = query.eq("student_id", filters.studentId);
  if (familyStudentIds !== null) query = query.in("student_id", familyStudentIds);

  const { data, error } = await query;
  if (error) {
    console.error("Failed to fetch document requests:", error);
    return [];
  }
  const rows = mapDocumentRequestRows(data);
  return [
    ...rows.filter((r) => r.status === "requested"),
    ...rows.filter((r) => r.status !== "requested"),
  ];
}

/** Student portal: open requests aimed at this student. */
export async function getStudentOpenDocumentRequests(): Promise<
  DocumentRequestRow[]
> {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];
  const { ctx, studentId, db } = resolved;
  const { data, error } = await db
    .from("document_requests")
    .select(DOCUMENT_REQUEST_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .eq("status", "requested")
    .order("created_at", { ascending: true });
  if (error) {
    console.error("Failed to fetch student document requests:", error);
    return [];
  }
  return mapDocumentRequestRows(data);
}

/** Family portal: open requests for the household's students. */
export async function getParentOpenDocumentRequests(): Promise<
  DocumentRequestRow[]
> {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];
  const { ctx, familyId, db } = resolved;
  const { data, error } = await db
    .from("document_requests")
    .select(DOCUMENT_REQUEST_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("family_id", familyId)
    .eq("status", "requested")
    .order("created_at", { ascending: true });
  if (error) {
    console.error("Failed to fetch family document requests:", error);
    return [];
  }
  return mapDocumentRequestRows(data);
}

/**
 * Version history for one document. Access is the same check the download
 * endpoint uses (requireDocumentAccess), applied by the caller (server
 * action) — this stays a firm-scoped read.
 */
export async function getDocumentVersions(documentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const db = getDb();
  const { data: doc } = await db
    .from("documents")
    .select("id")
    .eq("id", documentId)
    .eq("firm_id", ctx.firmId)
    .maybeSingle();
  if (!doc) return [];
  const { data, error } = await db
    .from("document_versions")
    .select(
      `id, version_number, created_at,
       uploader:uploaded_by_user_id(first_name, last_name)`
    )
    .eq("document_id", documentId)
    .order("version_number", { ascending: false });
  if (error) {
    console.error("Failed to fetch document versions:", error);
    return [];
  }
  return (data ?? []).map((v) => {
    const uploader = (
      Array.isArray(v.uploader) ? v.uploader[0] : v.uploader
    ) as { first_name: string; last_name: string } | null;
    return {
      id: v.id,
      version_number: v.version_number,
      created_at: v.created_at,
      uploaded_by: uploader
        ? `${uploader.first_name} ${uploader.last_name}`
        : "Unknown",
    };
  });
}

// ---------------------------------------------------------------------------
// Aid awards & testing plan (fix plan 10.6)
// ---------------------------------------------------------------------------

export interface AidComparisonRow {
  application_id: string;
  college_name: string;
  round: string | null;
  decision_result: string | null;
  deposit_status: string | null;
  cost_of_attendance: number | null;
  tuition_estimate: number | null;
  awards: {
    id: string;
    kind: string;
    name: string;
    annual_amount: number;
    renewable: boolean;
  }[];
}

function mapAidComparisonRows(
  data: Record<string, unknown>[] | null,
  studentState: string | null
): AidComparisonRow[] {
  return (data ?? []).map((a) => {
    const college = (Array.isArray(a.colleges) ? a.colleges[0] : a.colleges) as {
      name: string;
      tuition_in_state: number | null;
      tuition_out_state: number | null;
      net_price_avg: number | null;
      state_region: string | null;
    } | null;
    const listRow = (
      Array.isArray(a.student_colleges) ? a.student_colleges[0] : a.student_colleges
    ) as { round_type: string | null; deposit_status: string | null } | null;
    return {
      application_id: a.id as string,
      college_name: college?.name ?? "Unknown",
      round: listRow?.round_type ?? (a.application_type as string | null),
      decision_result: a.decision_result as string | null,
      deposit_status: listRow?.deposit_status ?? null,
      cost_of_attendance: a.cost_of_attendance as number | null,
      // Sticker tuition used only when no award-letter cost is recorded:
      // in-state when the student's home state matches, else out-of-state
      // (fix plan 11.4).
      tuition_estimate: pickTuitionEstimate(college, studentState),
      awards: (
        (a.aid_awards as AidComparisonRow["awards"] | null) ?? []
      ).slice(),
    };
  });
}

const AID_COMPARISON_SELECT = `id, application_type, decision_result,
  cost_of_attendance,
  colleges(name, tuition_in_state, tuition_out_state, net_price_avg, state_region),
  student_colleges(round_type, deposit_status),
  aid_awards(id, kind, name, annual_amount, renewable)`;

/** Read a to-one family's home state from a nested Supabase relation. */
function familyState(families: unknown): string | null {
  const f = (Array.isArray(families) ? families[0] : families) as
    | { state_region: string | null }
    | null;
  return f?.state_region ?? null;
}

/** Staff: accepted applications with award + cost data for one student. */
export async function getAidComparison(
  studentId: string
): Promise<AidComparisonRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];
  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && !scopedIds.includes(studentId)) return [];

  const db = getDb();
  const [{ data, error }, { data: student }] = await Promise.all([
    db
      .from("applications")
      .select(AID_COMPARISON_SELECT)
      .eq("firm_id", ctx.firmId)
      .eq("student_id", studentId)
      .eq("decision_result", "accepted"),
    db
      .from("students")
      .select("families(state_region)")
      .eq("id", studentId)
      .eq("firm_id", ctx.firmId)
      .maybeSingle(),
  ]);
  if (error) {
    console.error("Failed to fetch aid comparison:", error);
    return [];
  }
  return mapAidComparisonRows(data, familyState(student?.families));
}

/** Family portal: the household's accepted applications with aid data.
 * Aid is family-visible by design — it is the family's own financial info. */
export async function getParentAidComparison(): Promise<
  { student_name: string; rows: AidComparisonRow[] }[]
> {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];
  const { ctx, studentIds, db } = resolved;
  if (studentIds.length === 0) return [];

  const { data, error } = await db
    .from("applications")
    .select(
      `${AID_COMPARISON_SELECT}, student_id,
       students(first_name, last_name, families(state_region))`
    )
    .eq("firm_id", ctx.firmId)
    .in("student_id", studentIds)
    .eq("decision_result", "accepted");
  if (error) {
    console.error("Failed to fetch family aid comparison:", error);
    return [];
  }

  const byStudent = new Map<
    string,
    { student_name: string; state: string | null; raw: Record<string, unknown>[] }
  >();
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const student = (
      Array.isArray(row.students) ? row.students[0] : row.students
    ) as {
      first_name: string;
      last_name: string;
      families: unknown;
    } | null;
    const key = row.student_id as string;
    if (!byStudent.has(key)) {
      byStudent.set(key, {
        student_name: student
          ? `${student.first_name} ${student.last_name}`
          : "Student",
        state: familyState(student?.families),
        raw: [],
      });
    }
    byStudent.get(key)!.raw.push(row);
  }
  return [...byStudent.values()].map((group) => ({
    student_name: group.student_name,
    rows: mapAidComparisonRows(group.raw, group.state),
  }));
}

export interface TestSittingRow {
  id: string;
  test_type: string;
  test_date: string | null;
  registration_deadline: string | null;
  status: string;
  score: string | null;
  notes: string | null;
}

const TEST_SITTING_SELECT =
  "id, test_type, test_date, registration_deadline, status, score, notes";

/** Staff: one student's testing plan, soonest first. */
export async function getStudentTestSittings(
  studentId: string
): Promise<TestSittingRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];
  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && !scopedIds.includes(studentId)) return [];

  const db = getDb();
  const { data, error } = await db
    .from("test_sittings")
    .select(TEST_SITTING_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .order("test_date", { ascending: true, nullsFirst: false });
  if (error) {
    console.error("Failed to fetch test sittings:", error);
    return [];
  }
  return data ?? [];
}

/** Student portal: own testing plan (inherently student-visible). */
export async function getMyTestSittings(): Promise<TestSittingRow[]> {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];
  const { ctx, studentId, db } = resolved;
  const { data, error } = await db
    .from("test_sittings")
    .select(TEST_SITTING_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .order("test_date", { ascending: true, nullsFirst: false });
  if (error) {
    console.error("Failed to fetch portal test sittings:", error);
    return [];
  }
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Families
// ---------------------------------------------------------------------------
export async function getFamilies(filters?: {
  search?: string;
  archived?: boolean;
  page?: number;
  sort?: ListSort;
}): Promise<Paginated<{
  id: string;
  household_name: string;
  city: string | null;
  state_region: string | null;
  students: { id: string; name: string }[];
  primary_contact: string | null;
}>> {
  const page = resolvePage(filters?.page);
  const ctx = await resolveUserAndFirm();
  if (!ctx) return EMPTY_PAGE(page);

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return EMPTY_PAGE(page);

  const db = getDb();
  const { from, to } = pageBounds(page, LIST_PAGE_SIZE);
  const asc = filters?.sort?.dir !== "desc";

  // Role-scoped users: an inner join on their assigned students filters the
  // households in-DB (so the exact count is right and pagination is correct)
  // and returns only the assigned children. Owner/admin get a
  // plain left join over all children.
  const studentsSelect =
    scopedIds === null
      ? "students(id, first_name, last_name)"
      : "students!inner(id, first_name, last_name)";

  let query = db
    .from("families")
    .select(
      `id, household_name, city, state_region,
       ${studentsSelect},
       family_members(is_primary_contact, users:user_id(first_name, last_name))`,
      { count: "exact" }
    )
    .eq("firm_id", ctx.firmId);

  if (scopedIds !== null) {
    query = query.in("students.id", scopedIds);
  }

  // Server-side sort — real DB columns only (contact/count are derived).
  if (filters?.sort?.key === "city") {
    query = query.order("city", { ascending: asc });
  } else {
    query = query.order("household_name", { ascending: asc });
  }

  // Archived households leave the roster but stay reachable through the
  // Archived view (fix plan 7.5) — that's also how they get restored.
  if (filters?.archived) {
    query = query.not("archived_at", "is", null);
  } else {
    query = query.is("archived_at", null);
  }

  if (filters?.search) {
    query = query.ilike("household_name", `%${filters.search}%`);
  }

  const { data, error, count } = await query.range(from, to);
  assertNoQueryError(error, "getFamilies");

  const rows = (data ?? []).map((f) => {
    const members = (f as Record<string, unknown>).family_members as
      | Array<{
          is_primary_contact: boolean;
          users: { first_name: string; last_name: string };
        }>
      | undefined;
    const primary = members?.find((m) => m.is_primary_contact);
    const contact = primary?.users ?? members?.[0]?.users;
    const students = ((f as Record<string, unknown>).students as
      | Array<{ id: string; first_name: string; last_name: string }>
      | undefined) ?? [];

    return {
      id: f.id,
      household_name: f.household_name,
      city: f.city,
      state_region: f.state_region,
      students: students.map((s) => ({ id: s.id, name: `${s.first_name} ${s.last_name}` })),
      primary_contact: contact
        ? `${contact.first_name} ${contact.last_name}`
        : null,
    };
  });

  return { rows, total: count ?? rows.length, page, pageSize: LIST_PAGE_SIZE };
}

/** Lightweight full family list for pickers (new-student form). */
export async function getFamiliesForSelect(): Promise<
  Array<{ id: string; household_name: string }>
> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  const db = getDb();

  // Owner/admin: every household. Literal select strings keep the Supabase
  // type parser happy (a computed select string is typed too loosely).
  if (scopedIds === null) {
    const { data } = await db
      .from("families")
      .select("id, household_name")
      .eq("firm_id", ctx.firmId)
      .is("archived_at", null)
      .order("household_name", { ascending: true });
    return data ?? [];
  }

  if (scopedIds.length === 0) return [];

  // Role-scoped: only households containing an assigned student.
  const { data } = await db
    .from("families")
    .select("id, household_name, students!inner(id)")
    .eq("firm_id", ctx.firmId)
    .is("archived_at", null)
    .in("students.id", scopedIds)
    .order("household_name", { ascending: true });

  // Dedupe: the inner join can repeat a family once per assigned child.
  const seen = new Set<string>();
  const out: Array<{ id: string; household_name: string }> = [];
  for (const f of data ?? []) {
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    out.push({ id: f.id, household_name: f.household_name });
  }
  return out;
}

export interface FamilyStudentSummary {
  id: string;
  first_name: string;
  last_name: string;
  graduation_year: number;
  status: string;
}

/** Request-deduplicated getFamilyById: the family workspace layout and its
 * sub-pages both read the household in one render (13.0). */
export const getFamilyByIdCached = cache(getFamilyById);

export async function getFamilyById(id: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return null;

  const db = getDb();
  const { data: family } = await db
    .from("families")
    .select("*")
    .eq("id", id)
    .eq("firm_id", ctx.firmId)
    .single();

  if (!family) return null;

  let studentsQuery = db
    .from("students")
    .select("id, first_name, last_name, graduation_year, status")
    .eq("family_id", id)
    .eq("firm_id", ctx.firmId);
  if (scopedIds !== null) {
    studentsQuery = studentsQuery.in("id", scopedIds);
  }

  const [members, students, notes, documents, invitations] = await Promise.all([
    db
      .from("family_members")
      .select(
        "id, relationship_type, is_primary_contact, users:user_id(id, first_name, last_name, email, auth_provider_user_id)"
      )
      .eq("family_id", id)
      .eq("firm_id", ctx.firmId),
    studentsQuery,
    db
      .from("notes")
      .select("id, title, body, created_at, note_type, visibility_scope")
      .is("archived_at", null)
      .eq("firm_id", ctx.firmId)
      .eq("family_id", id)
      .order("created_at", { ascending: false })
      .limit(5),
    db
      .from("documents")
      .select("id, title, category, created_at")
      .eq("firm_id", ctx.firmId)
      .eq("family_id", id)
      .order("created_at", { ascending: false })
      .limit(5),
    db
      .from("family_invitations")
      .select("id, family_member_id, email, status, sent_at, accepted_at")
      .eq("firm_id", ctx.firmId)
      .eq("family_id", id)
      .order("sent_at", { ascending: false }),
  ]);

  // Role-scoped user with no assigned children in this family can't see it.
  if (scopedIds !== null && (students.data ?? []).length === 0) {
    return null;
  }

  // Per-member portal status for the invite controls: a member has an active
  // account when their linked user is no longer an "invited_" placeholder.
  const inviteRows = invitations.data ?? [];
  const membersWithPortal = (members.data ?? []).map((m) => {
    const memberUser = (m as Record<string, unknown>).users as {
      id: string;
      first_name: string;
      last_name: string;
      email: string;
      auth_provider_user_id: string;
    } | null;
    const pendingInvite =
      inviteRows.find(
        (inv) => inv.family_member_id === m.id && inv.status === "pending"
      ) ?? null;
    const hasAccount =
      !!memberUser && !isPlaceholderUser(memberUser.auth_provider_user_id);
    return {
      id: m.id,
      relationship_type: m.relationship_type,
      is_primary_contact: m.is_primary_contact,
      users: memberUser
        ? {
            first_name: memberUser.first_name,
            last_name: memberUser.last_name,
            email: memberUser.email,
          }
        : { first_name: "Unknown", last_name: "", email: "" },
      portal_status: hasAccount
        ? ("active" as const)
        : pendingInvite
          ? ("pending" as const)
          : ("none" as const),
      pending_invitation: pendingInvite
        ? {
            id: pendingInvite.id,
            email: pendingInvite.email,
            sent_at: pendingInvite.sent_at,
          }
        : null,
    };
  });

  return {
    ...family,
    members: membersWithPortal,
    students: (students.data ?? []) as FamilyStudentSummary[],
    recentNotes: notes.data ?? [],
    recentDocuments: documents.data ?? [],
  };
}

// ---------------------------------------------------------------------------
// Student & Family Meetings
// ---------------------------------------------------------------------------
export async function getStudentMeetings(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const db = getDb();
  const { data } = await db
    .from("meetings")
    .select("id, title, meeting_type, scheduled_start_at, scheduled_end_at, location_text")
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .gte("scheduled_start_at", new Date().toISOString())
    .order("scheduled_start_at", { ascending: true })
    .limit(10);

  return data ?? [];
}

export async function getFamilyMeetings(familyId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const db = getDb();

  // Find all students in this family
  const { data: students } = await db
    .from("students")
    .select("id")
    .eq("family_id", familyId)
    .eq("firm_id", ctx.firmId);

  if (!students || students.length === 0) return [];

  const studentIds = students.map((s) => s.id);

  const { data } = await db
    .from("meetings")
    .select(
      `id, title, meeting_type, scheduled_start_at, scheduled_end_at, location_text,
       students(first_name, last_name)`
    )
    .eq("firm_id", ctx.firmId)
    .in("student_id", studentIds)
    .gte("scheduled_start_at", new Date().toISOString())
    .order("scheduled_start_at", { ascending: true })
    .limit(10);

  return (data ?? []).map((m) => {
    const student = (m as Record<string, unknown>).students as
      | { first_name: string; last_name: string }
      | undefined;
    return {
      ...m,
      student_name: student ? `${student.first_name} ${student.last_name}` : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Meetings (Calendar)
// ---------------------------------------------------------------------------
/**
 * Portal-account clients per student (the student + their family's
 * parents/guardians with claimed accounts) for attendee/participant pickers.
 * Scoped to the caller's assigned students for non-firm-wide staff.
 */
export async function getClientsByStudent(): Promise<
  Record<string, { id: string; name: string; role: "student" | "parent" }[]>
> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return {};

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return {};

  const db = getDb();
  let studentsQuery = db
    .from("students")
    .select(
      "id, family_id, users:user_id(id, first_name, last_name, auth_provider_user_id)"
    )
    .eq("firm_id", ctx.firmId)
    .is("archived_at", null);
  if (scopedIds !== null) {
    studentsQuery = studentsQuery.in("id", scopedIds);
  }
  const { data: students } = await studentsQuery;
  if (!students || students.length === 0) return {};

  const familyIds = Array.from(new Set(students.map((s) => s.family_id)));
  const { data: members } = await db
    .from("family_members")
    .select(
      "family_id, relationship_type, users:user_id(id, first_name, last_name, auth_provider_user_id)"
    )
    .eq("firm_id", ctx.firmId)
    .in("family_id", familyIds);

  const parentsByFamily = new Map<
    string,
    { id: string; name: string; role: "parent" }[]
  >();
  for (const m of members ?? []) {
    if (!["parent", "guardian"].includes(m.relationship_type)) continue;
    const u = m.users as unknown as {
      id: string;
      first_name: string;
      last_name: string;
      auth_provider_user_id: string;
    } | null;
    if (!u || isPlaceholderUser(u.auth_provider_user_id)) continue;
    const list = parentsByFamily.get(m.family_id) ?? [];
    list.push({
      id: u.id,
      name: `${u.first_name} ${u.last_name}`,
      role: "parent",
    });
    parentsByFamily.set(m.family_id, list);
  }

  const result: Record<
    string,
    { id: string; name: string; role: "student" | "parent" }[]
  > = {};
  for (const s of students) {
    const clients: { id: string; name: string; role: "student" | "parent" }[] =
      [];
    const u = s.users as unknown as {
      id: string;
      first_name: string;
      last_name: string;
      auth_provider_user_id: string;
    } | null;
    if (u && !isPlaceholderUser(u.auth_provider_user_id)) {
      clients.push({
        id: u.id,
        name: `${u.first_name} ${u.last_name}`,
        role: "student",
      });
    }
    clients.push(...(parentsByFamily.get(s.family_id) ?? []));
    result[s.id] = clients;
  }
  return result;
}

export async function getMeetings(filters?: {
  month?: number;
  year?: number;
  /** Explicit ISO range — used by the week/day calendar views (10.7);
   * takes precedence over month/year. */
  rangeStart?: string;
  rangeEnd?: string;
  /** Pin to one student (the student workspace's Meetings page, 13.0). */
  studentId?: string;
  /** Pin to one household's students (the family workspace's Meetings page). */
  familyId?: string;
}) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const familyStudentIds = filters?.familyId
    ? await getFamilyStudentIds(ctx.firmId, filters.familyId)
    : null;
  if (familyStudentIds !== null && familyStudentIds.length === 0) return [];

  const db = getDb();

  const now = new Date();
  const year = filters?.year ?? now.getFullYear();
  const month = filters?.month ?? now.getMonth(); // 0-indexed

  const start = filters?.rangeStart
    ? new Date(filters.rangeStart)
    : new Date(year, month, 1);
  const end = filters?.rangeEnd
    ? new Date(filters.rangeEnd)
    : new Date(year, month + 1, 0, 23, 59, 59);

  let query = db
    .from("meetings")
    .select(
      `id, title, meeting_type, scheduled_start_at, scheduled_end_at,
       location_text, agenda, summary, visibility_scope, created_at,
       booking_source,
       students(id, first_name, last_name),
       meeting_attendees(
         user_id, attendance_status,
         users:user_id(first_name, last_name)
       )`
    )
    .eq("firm_id", ctx.firmId)
    .gte("scheduled_start_at", start.toISOString())
    .lte("scheduled_start_at", end.toISOString())
    .order("scheduled_start_at", { ascending: true });

  if (scopedIds !== null) {
    query = query.in("student_id", scopedIds);
  }
  if (filters?.studentId) {
    query = query.eq("student_id", filters.studentId);
  }
  if (familyStudentIds !== null) {
    query = query.in("student_id", familyStudentIds);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch meetings:", error);
    return [];
  }

  return (data ?? []).map((m) => {
    const student = (m as Record<string, unknown>).students as
      | { id: string; first_name: string; last_name: string }
      | undefined;
    const attendees = (
      (m as Record<string, unknown>).meeting_attendees as Array<{
        user_id: string;
        attendance_status: string | null;
        users: { first_name: string; last_name: string };
      }>
    ) ?? [];
    return {
      id: m.id,
      title: m.title,
      meeting_type: m.meeting_type,
      scheduled_start_at: m.scheduled_start_at,
      scheduled_end_at: m.scheduled_end_at,
      location_text: m.location_text,
      agenda: m.agenda,
      summary: m.summary,
      canPolishSummary: canPolishMeetingSummary(ctx.role),
      visibility_scope: m.visibility_scope,
      booking_source: (m.booking_source as string | null) ?? "staff",
      student_id: student?.id ?? null,
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : null,
      attendees: attendees.map((a) => ({
        user_id: a.user_id,
        name: `${a.users.first_name} ${a.users.last_name}`,
        status: a.attendance_status,
      })),
    };
  });
}

export async function getUpcomingMeetings(limit = 10) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();

  let query = db
    .from("meetings")
    .select(
      `id, title, meeting_type, scheduled_start_at, scheduled_end_at,
       location_text, students(first_name, last_name)`
    )
    .eq("firm_id", ctx.firmId)
    .gte("scheduled_start_at", new Date().toISOString())
    .order("scheduled_start_at", { ascending: true })
    .limit(limit);
  if (scopedIds !== null) {
    query = query.in("student_id", scopedIds);
  }
  const { data } = await query;

  return (data ?? []).map((m) => {
    const student = (m as Record<string, unknown>).students as
      | { first_name: string; last_name: string }
      | undefined;
    return {
      id: m.id,
      title: m.title,
      meeting_type: m.meeting_type,
      scheduled_start_at: m.scheduled_start_at,
      scheduled_end_at: m.scheduled_end_at,
      location_text: m.location_text,
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : null,
    };
  });
}

export async function getUpcomingDeadlines(limit = 10) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();

  let query = db
    .from("applications")
    .select(
      `id, stage, deadline_at,
       students(first_name, last_name),
       colleges(name)`
    )
    .eq("firm_id", ctx.firmId)
    .not("stage", "in", "(decision_received,withdrawn)")
    .gte("deadline_at", new Date().toISOString())
    .order("deadline_at", { ascending: true })
    .limit(limit);
  if (scopedIds !== null) {
    query = query.in("student_id", scopedIds);
  }
  const { data } = await query;

  return (data ?? []).map((a) => {
    const student = (a as Record<string, unknown>).students as
      | { first_name: string; last_name: string }
      | undefined;
    const college = (a as Record<string, unknown>).colleges as
      | { name: string }
      | undefined;
    return {
      id: a.id,
      stage: a.stage,
      deadline_at: a.deadline_at,
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : null,
      college_name: college?.name ?? "Unknown",
    };
  });
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
export async function getReportData(filters?: {
  classYear?: string;
  counselorId?: string;
}) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();

  // Scoping (fix plan 10.2): class-year and counselor narrow the firm-wide
  // aggregates. Counselor scoping resolves to their assigned student ids.
  const classYear = filters?.classYear ? parseInt(filters.classYear) : null;
  let counselorStudentIds: string[] | null = null;
  if (filters?.counselorId) {
    const { data } = await db
      .from("student_staff_assignments")
      .select("student_id")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", filters.counselorId);
    counselorStudentIds = (data ?? []).map((r) => r.student_id);
  }

  // Sentinel keeps `.in()` valid when a counselor has zero assignments.
  const counselorIds =
    counselorStudentIds === null
      ? null
      : counselorStudentIds.length > 0
        ? counselorStudentIds
        : ["00000000-0000-4000-8000-000000000000"];

  let studentsQ = db
    .from("students")
    .select("status")
    .eq("firm_id", ctx.firmId)
    .is("archived_at", null);
  if (classYear) studentsQ = studentsQ.eq("graduation_year", classYear);
  if (counselorIds) studentsQ = studentsQ.in("id", counselorIds);

  let appsQ = db
    .from("applications")
    .select("stage, students!inner(graduation_year)")
    .eq("firm_id", ctx.firmId);
  if (classYear) appsQ = appsQ.eq("students.graduation_year", classYear);
  if (counselorIds) appsQ = appsQ.in("student_id", counselorIds);

  let decisionsQ = db
    .from("applications")
    .select("decision_result, students!inner(graduation_year)")
    .eq("firm_id", ctx.firmId)
    .eq("stage", "decision_received")
    .not("decision_result", "is", null);
  if (classYear) decisionsQ = decisionsQ.eq("students.graduation_year", classYear);
  if (counselorIds) decisionsQ = decisionsQ.in("student_id", counselorIds);

  let tasksQ = db
    .from("tasks")
    .select("status")
    .eq("firm_id", ctx.firmId)
    .is("archived_at", null);
  if (counselorIds) tasksQ = tasksQ.in("student_id", counselorIds);

  const [
    studentsByStatus,
    appsByStage,
    appDecisions,
    taskStats,
    messageCount,
    caseload,
  ] = await Promise.all([
    studentsQ,
    appsQ,
    decisionsQ,
    tasksQ,
    // Messages
    db
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("firm_id", ctx.firmId),
    // Caseload: students per counselor
    db
      .from("student_staff_assignments")
      .select("user_id, assignment_type, users:user_id(first_name, last_name)")
      .eq("firm_id", ctx.firmId)
      .eq("is_primary", true),
  ]);

  // Count by group helper
  function countBy<T extends Record<string, unknown>>(
    rows: T[] | null,
    key: string
  ): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const row of rows ?? []) {
      const val = String(row[key] ?? "unknown");
      counts[val] = (counts[val] ?? 0) + 1;
    }
    return counts;
  }

  // Caseload aggregation
  const counselorMap = new Map<string, { name: string; count: number }>();
  for (const a of caseload.data ?? []) {
    const user = (a as Record<string, unknown>).users as {
      first_name: string;
      last_name: string;
    };
    const key = a.user_id as string;
    const existing = counselorMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      counselorMap.set(key, {
        name: `${user.first_name} ${user.last_name}`,
        count: 1,
      });
    }
  }

  return {
    studentsByStatus: countBy(studentsByStatus.data, "status"),
    applicationsByStage: countBy(appsByStage.data, "stage"),
    decisionOutcomes: countBy(appDecisions.data, "decision_result"),
    tasksByStatus: countBy(taskStats.data, "status"),
    totalConversations: messageCount.count ?? 0,
    caseload: Array.from(counselorMap.values()).sort(
      (a, b) => b.count - a.count
    ),
  };
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export async function getFirmSettings() {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();

  const [firmResult, settingsResult, membersResult] = await Promise.all([
    db.from("firms").select("*").eq("id", ctx.firmId).single(),
    db.from("firm_settings").select("*").eq("firm_id", ctx.firmId).single(),
    db
      .from("firm_memberships")
      .select(
        "id, role, status, joined_at, users:user_id(id, first_name, last_name, email)"
      )
      .eq("firm_id", ctx.firmId)
      .eq("status", "active")
      .in("role", [...STAFF_ROLE_LIST])
      .order("joined_at", { ascending: true }),
  ]);

  return {
    firm: firmResult.data,
    settings: settingsResult.data,
    role: ctx.role,
    members: (membersResult.data ?? []).map((m) => {
      const user = (m as Record<string, unknown>).users as {
        id: string;
        first_name: string;
        last_name: string;
        email: string;
      };
      return {
        id: m.id,
        role: m.role,
        status: m.status,
        joined_at: m.joined_at,
        user_id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        email: user.email,
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Meeting self-booking (fix plan 13.1)
// ---------------------------------------------------------------------------
export interface BookingSettingsRow {
  enabled: boolean;
  timezone: string;
  slot_minutes: number;
  min_notice_hours: number;
  max_days_ahead: number;
  location_text: string | null;
}

export interface BookingWindowRow {
  weekday: number;
  start_minute: number;
  end_minute: number;
}

/** Staff: the caller's own booking rules and windows (Settings card). */
export async function getMyBookingSettings(): Promise<{
  settings: BookingSettingsRow | null;
  windows: BookingWindowRow[];
} | null> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return null;
  const db = getDb();
  const [settings, windows] = await Promise.all([
    db
      .from("staff_booking_settings")
      .select("enabled, timezone, slot_minutes, min_notice_hours, max_days_ahead, location_text")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", ctx.dbUserId)
      .maybeSingle(),
    db
      .from("staff_availability_windows")
      .select("weekday, start_minute, end_minute")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", ctx.dbUserId)
      .order("weekday")
      .order("start_minute"),
  ]);
  assertNoQueryError(settings.error, "getMyBookingSettings");
  assertNoQueryError(windows.error, "getMyBookingSettings.windows");
  return {
    settings: (settings.data as BookingSettingsRow | null) ?? null,
    windows: (windows.data ?? []) as BookingWindowRow[],
  };
}

export interface BookableCounselor {
  user_id: string;
  name: string;
  is_primary: boolean;
}

/**
 * Parent portal: for each of the household's active students, the assigned
 * staff who have published booking availability. Assignment is the
 * relationship that makes a counselor bookable — a family never sees the
 * rest of the firm's staff here.
 */
export async function getBookableCounselorsForFamily(): Promise<{
  students: { id: string; first_name: string; last_name: string }[];
  counselorsByStudent: Record<string, BookableCounselor[]>;
} | null> {
  const resolved = await resolveParentForPortal();
  if (!resolved) return null;
  const { ctx, students, studentIds, db } = resolved;
  if (studentIds.length === 0) return { students: [], counselorsByStudent: {} };

  const [assignments, enabled] = await Promise.all([
    db
      .from("student_staff_assignments")
      .select("student_id, user_id, is_primary, users:user_id(first_name, last_name)")
      .eq("firm_id", ctx.firmId)
      .in("student_id", studentIds),
    db
      .from("staff_booking_settings")
      .select("user_id")
      .eq("firm_id", ctx.firmId)
      .eq("enabled", true),
  ]);
  assertNoQueryError(assignments.error, "getBookableCounselorsForFamily");
  assertNoQueryError(enabled.error, "getBookableCounselorsForFamily.settings");
  const bookable = new Set((enabled.data ?? []).map((r) => r.user_id as string));

  const counselorsByStudent: Record<string, BookableCounselor[]> = {};
  for (const a of assignments.data ?? []) {
    if (!bookable.has(a.user_id as string)) continue;
    const u = (a as Record<string, unknown>).users as
      | { first_name: string; last_name: string }
      | null;
    const list = counselorsByStudent[a.student_id as string] ?? [];
    if (list.some((c) => c.user_id === a.user_id)) continue;
    list.push({
      user_id: a.user_id as string,
      name: u ? `${u.first_name} ${u.last_name}` : "Counselor",
      is_primary: !!a.is_primary,
    });
    counselorsByStudent[a.student_id as string] = list;
  }
  for (const list of Object.values(counselorsByStudent)) {
    list.sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.name.localeCompare(b.name));
  }
  return {
    students: students.map((s) => ({ id: s.id, first_name: s.first_name, last_name: s.last_name })),
    counselorsByStudent,
  };
}

/**
 * Parent portal: open slots for one assigned counselor and one of the
 * household's students. Recomputed on every request (the booking action
 * calls the same function to verify the chosen slot). Returns null when the
 * pairing is not bookable for this family.
 */
export async function getBookingSlots(input: {
  staffUserId: string;
  studentId: string;
}): Promise<{
  slots: Slot[];
  rules: BookingSettingsRow;
  counselorName: string;
  student: { id: string; first_name: string; last_name: string; user_id: string | null };
} | null> {
  const resolved = await resolveParentForPortal();
  if (!resolved) return null;
  const { ctx, studentIds, db } = resolved;
  if (!studentIds.includes(input.studentId)) return null;

  const [assignment, settings, windows, student] = await Promise.all([
    db
      .from("student_staff_assignments")
      .select("user_id, users:user_id(first_name, last_name)")
      .eq("firm_id", ctx.firmId)
      .eq("student_id", input.studentId)
      .eq("user_id", input.staffUserId)
      .limit(1)
      .maybeSingle(),
    db
      .from("staff_booking_settings")
      .select("enabled, timezone, slot_minutes, min_notice_hours, max_days_ahead, location_text")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", input.staffUserId)
      .maybeSingle(),
    db
      .from("staff_availability_windows")
      .select("weekday, start_minute, end_minute")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", input.staffUserId),
    db
      .from("students")
      .select("id, first_name, last_name, user_id")
      .eq("firm_id", ctx.firmId)
      .eq("id", input.studentId)
      .maybeSingle(),
  ]);
  const rules = settings.data as BookingSettingsRow | null;
  if (!assignment.data || !rules || !rules.enabled || !student.data) return null;

  const now = Date.now();
  const horizonEnd = new Date(now + (rules.max_days_ahead + 1) * 86_400_000).toISOString();
  const nowIso = new Date(now).toISOString();
  // The counselor's existing commitments: meetings they attend or created.
  // Only the time range is read — never titles or notes — so a parent's
  // booking page learns nothing about other families.
  const [attending, created] = await Promise.all([
    db
      .from("meetings")
      .select("scheduled_start_at, scheduled_end_at, meeting_attendees!inner(user_id)")
      .eq("firm_id", ctx.firmId)
      .eq("meeting_attendees.user_id", input.staffUserId)
      .gte("scheduled_start_at", nowIso)
      .lte("scheduled_start_at", horizonEnd),
    db
      .from("meetings")
      .select("scheduled_start_at, scheduled_end_at")
      .eq("firm_id", ctx.firmId)
      .eq("created_by_user_id", input.staffUserId)
      .gte("scheduled_start_at", nowIso)
      .lte("scheduled_start_at", horizonEnd),
  ]);
  const busy: BusyInterval[] = [...(attending.data ?? []), ...(created.data ?? [])]
    .filter((m) => m.scheduled_start_at)
    .map((m) => ({ start: m.scheduled_start_at as string, end: (m.scheduled_end_at as string | null) ?? null }));

  const u = (assignment.data as Record<string, unknown>).users as
    | { first_name: string; last_name: string }
    | null;
  return {
    slots: generateSlots({
      windows: (windows.data ?? []) as BookingWindowRow[],
      rules,
      busy,
      nowMs: now,
    }),
    rules,
    counselorName: u ? `${u.first_name} ${u.last_name}` : "Counselor",
    student: student.data as { id: string; first_name: string; last_name: string; user_id: string | null },
  };
}

// ---------------------------------------------------------------------------
// Essay Drafts
// ---------------------------------------------------------------------------
export async function getEssayDrafts(filters?: {
  search?: string;
  status?: string;
  essay_type?: string;
  student_id?: string;
}) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  const db = getDb();
  let query = db
    .from("essay_drafts")
    .select(
      `id, title, essay_type, status, prompt_text, body, word_count_target,
       current_version_number, visibility_scope, created_at, updated_at,
       students(id, first_name, last_name),
       creator:created_by_user_id(first_name, last_name)`
    )
    .eq("firm_id", ctx.firmId)
    .order("updated_at", { ascending: false });

  if (scopedIds !== null) {
    query = query.in("student_id", scopedIds);
  }
  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  if (filters?.essay_type) {
    query = query.eq("essay_type", filters.essay_type);
  }
  if (filters?.student_id) {
    query = query.eq("student_id", filters.student_id);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch essay drafts:", error);
    return [];
  }

  let results = (data ?? []).map((d) => {
    const student = (d as Record<string, unknown>).students as
      | { id: string; first_name: string; last_name: string }
      | undefined;
    const creator = (d as Record<string, unknown>).creator as
      | { first_name: string; last_name: string }
      | undefined;
    const body = (d.body as string) ?? "";
    const wordCount = body
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0).length;

    return {
      id: d.id,
      title: d.title ?? "Untitled",
      essay_type: d.essay_type,
      status: d.status,
      prompt_text: d.prompt_text,
      word_count: wordCount,
      word_count_target: d.word_count_target as number | null,
      current_version_number: d.current_version_number,
      visibility_scope: d.visibility_scope,
      created_at: d.created_at,
      updated_at: d.updated_at,
      student_id: student?.id ?? "",
      student_name: student
        ? `${student.first_name} ${student.last_name}`
        : "Unknown",
      created_by: creator
        ? `${creator.first_name} ${creator.last_name}`
        : "Unknown",
    };
  });

  if (filters?.search) {
    const term = filters.search.toLowerCase();
    results = results.filter(
      (d) =>
        d.title.toLowerCase().includes(term) ||
        d.student_name.toLowerCase().includes(term) ||
        d.essay_type.toLowerCase().includes(term)
    );
  }

  return results;
}

export async function getEssayDraftById(id: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return null;

  const db = getDb();
  try { await requireEssayReadAccess(db, ctx, id); } catch (error) { if (error instanceof AuthorizationError) return null; throw error; }

  const { data: draft } = await db
    .from("essay_drafts")
    .select(
      `*,
       students(id, first_name, last_name),
       creator:created_by_user_id(first_name, last_name)`
    )
    .eq("id", id)
    .eq("firm_id", ctx.firmId)
    .single();

  if (!draft) return null;

  const { data: versions } = await db
    .from("essay_draft_versions")
    .select(
      `id, version_number, body, commentary, created_at, essay_drafts!essay_draft_versions_essay_draft_id_fkey!inner(firm_id),
       author:created_by_user_id(first_name, last_name)`
    )
    .eq("essay_draft_id", id)
    .eq("essay_drafts.firm_id", ctx.firmId)
    .order("version_number", { ascending: false });

  // Historical suggestions remain staff-only; new planning uses essay_ai_requests.
  const { data: aiSuggestions, error: aiSuggestionsError } = await db
    .from("essay_ai_suggestions")
    .select("id, kind, content, created_at")
    .eq("essay_draft_id", id)
    .eq("firm_id", ctx.firmId)
    .order("created_at", { ascending: false });

  if (aiSuggestionsError) throw new Error("Unable to load earlier essay assistance");

  const latestByKind = new Map<string, { id: string; content: unknown; created_at: string }>();
  for (const row of aiSuggestions ?? []) {
    if (!latestByKind.has(row.kind as string)) {
      latestByKind.set(row.kind as string, {
        id: row.id,
        content: row.content,
        created_at: row.created_at,
      });
    }
  }

  const student = (draft as Record<string, unknown>).students as
    | { id: string; first_name: string; last_name: string }
    | undefined;
  const creator = (draft as Record<string, unknown>).creator as
    | { first_name: string; last_name: string }
    | undefined;

  const body = (draft.body as string) ?? "";
  const wordCount = body
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;

  return {
    id: draft.id,
    title: draft.title ?? "Untitled",
    essay_type: draft.essay_type,
    status: draft.status,
    student_college_id: draft.student_college_id ?? null,
    application_phase: draft.application_phase as string,
    character_count_limit: draft.character_count_limit as number | null,
    library_prompt_snapshot: draft.library_prompt_snapshot as unknown,
    prompt_text: draft.prompt_text,
    body: draft.body ?? "",
    word_count: wordCount,
    word_count_target: draft.word_count_target as number | null,
    current_version_number: draft.current_version_number,
    submitted_version_id: draft.submitted_version_id as string | null,
    visibility_scope: draft.visibility_scope,
    created_at: draft.created_at,
    updated_at: draft.updated_at,
    student_id: student?.id ?? "",
    student_name: student
      ? `${student.first_name} ${student.last_name}`
      : "Unknown",
    created_by: creator
      ? `${creator.first_name} ${creator.last_name}`
      : "Unknown",
    current_user_id: ctx.dbUserId,
    // These columns hold structured JSON we wrote via the AI actions
    // (validated against Zod schemas before insert). Cast through unknown to
    // hand them back at the action-layer types without re-validating here.
    prompt_analysis: draft.prompt_analysis as unknown as
      | import("@/lib/ai/schemas").PromptAnalysis
      | null,
    prompt_analysis_at: draft.prompt_analysis_at as string | null,
    prompt_type: draft.prompt_type as string | null,
    word_count_limit: draft.word_count_limit as number | null,
    earlier_planning: (aiSuggestions ?? []).flatMap((row): import("@/lib/ai/schemas").EarlierEssayPlanningResult[] =>
      row.kind === "brainstorm" || row.kind === "outline"
        ? [{ id: row.id, kind: row.kind, content: row.content, created_at: row.created_at }]
        : []),
    latest_outline: (latestByKind.get("outline") ?? null) as
      | { id: string; content: import("@/lib/ai/schemas").OutlineResult; created_at: string }
      | null,
    latest_coach_review: (latestByKind.get("coach_review") ?? null) as
      | { id: string; content: import("@/lib/ai/schemas").CoachReviewResult; created_at: string }
      | null,
    versions: (versions ?? []).map((v) => {
      const author = (v as Record<string, unknown>).author as
        | { first_name: string; last_name: string }
        | undefined;
      return {
        id: v.id,
        version_number: v.version_number,
        body: v.body ?? "",
        commentary: v.commentary,
        created_at: v.created_at,
        author_name: author
          ? `${author.first_name} ${author.last_name}`
          : "Unknown",
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Workflow templates
// ---------------------------------------------------------------------------

export interface WorkflowTemplateRow {
  id: string;
  firm_id: string | null;
  name: string;
  description: string | null;
  category: string | null;
  workflow_type: string;
  grade_level: string | null;
  instantiation_scope: string;
  is_system_template: boolean;
  is_active: boolean;
  is_default: boolean;
  step_count: number;
  active_workflow_count: number;
}

export async function getWorkflowTemplates(filters?: {
  category?: string;
  activeOnly?: boolean;
}): Promise<WorkflowTemplateRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const db = getDb();
  const scopedIds = await getAssignedStudentIds(ctx);
  let query = db
    .from("workflow_templates")
    .select(
      "id, firm_id, name, description, category, workflow_type, grade_level, instantiation_scope, is_system_template, is_active, is_default, workflow_template_steps(id), student_workflows(id, status, firm_id, student_id)",
    )
    .eq("student_workflows.firm_id",ctx.firmId)
    .or(`firm_id.eq.${ctx.firmId},is_system_template.eq.true`);

  if (filters?.category) query = query.eq("category", filters.category);
  if (filters?.activeOnly) query = query.eq("is_active", true);

  const { data } = await query
    .order("grade_level", { ascending: true, nullsFirst: false })
    .order("name", { ascending: true });

  return (data ?? []).map((row) => {
    const steps = (row.workflow_template_steps ?? []) as { id: string }[];
    const instances = (row.student_workflows ?? []) as { status: string; firm_id:string; student_id:string }[];
    return {
      id: row.id,
      firm_id: row.firm_id,
      name: row.name,
      description: row.description,
      category: row.category,
      workflow_type: row.workflow_type,
      grade_level: row.grade_level,
      instantiation_scope: row.instantiation_scope ?? "student",
      is_system_template: row.is_system_template,
      is_active: row.is_active,
      is_default: row.is_default,
      step_count: steps.length,
      active_workflow_count: instances.filter(
        (i) => i.firm_id===ctx.firmId && (scopedIds===null || scopedIds.includes(i.student_id)) && ["in_progress","not_started"].includes(i.status),
      ).length,
    };
  });
}

export interface WorkflowTemplateStepRow {
  completion_mode: string;
  id: string;
  workflow_template_id: string;
  name: string;
  description: string | null;
  step_order: number;
  step_type: string;
  task_type: string | null;
  default_assignee_role: string | null;
  default_due_offset_days: number | null;
  depends_on_step_id: string | null;
  is_required: boolean;
  visibility_scope: string;
}

export interface WorkflowTemplateDetail extends WorkflowTemplateRow {
  steps: WorkflowTemplateStepRow[];
  is_editable: boolean;
}

export async function getWorkflowTemplateWithSteps(
  templateId: string,
): Promise<WorkflowTemplateDetail | null> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();
  const scopedIds = await getAssignedStudentIds(ctx);
  const { data } = await db
    .from("workflow_templates")
    .select(
      "*, workflow_template_steps(*), student_workflows(id, status, firm_id, student_id)",
    )
    .eq("student_workflows.firm_id",ctx.firmId)
    .eq("id", templateId)
    .single();

  if (!data) return null;

  const accessible = data.is_system_template || data.firm_id === ctx.firmId;
  if (!accessible) return null;

  const steps = ((data.workflow_template_steps ?? []) as WorkflowTemplateStepRow[])
    .slice()
    .sort((a, b) => a.step_order - b.step_order);
  const instances = (data.student_workflows ?? []) as { status: string; firm_id:string; student_id:string }[];

  return {
    id: data.id,
    firm_id: data.firm_id,
    name: data.name,
    description: data.description,
    category: data.category,
    workflow_type: data.workflow_type,
    grade_level: data.grade_level,
    instantiation_scope: data.instantiation_scope ?? "student",
    is_system_template: data.is_system_template,
    is_active: data.is_active,
    is_default: data.is_default,
    step_count: steps.length,
    active_workflow_count: instances.filter(
      (i) => i.firm_id===ctx.firmId && (scopedIds===null || scopedIds.includes(i.student_id)) && ["in_progress","not_started"].includes(i.status),
    ).length,
    steps,
    is_editable: !data.is_system_template && data.firm_id === ctx.firmId,
  };
}

/** Per-college templates available to apply from a student's college list. */
export async function getPerCollegeWorkflowTemplates(): Promise<
  Array<{ id: string; name: string; description: string | null; step_count: number }>
> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const db = getDb();
  const { data } = await db
    .from("workflow_templates")
    .select("id, name, description, workflow_template_steps(id)")
    .or(`firm_id.eq.${ctx.firmId},is_system_template.eq.true`)
    .eq("instantiation_scope", "student_college")
    .eq("is_active", true)
    .order("name", { ascending: true });

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    step_count: (row.workflow_template_steps ?? []).length,
  }));
}

// ---------------------------------------------------------------------------
// Workflow progress (staff + portal views)
// ---------------------------------------------------------------------------

export interface WorkflowStepProgress {
  id: string;
  title: string;
  description: string | null;
  status: string;
  step_order: number;
  due_date: string | null;
  depends_on_step_id: string | null;
  visibility_scope: string;
  assignee_name: string | null;
  task_id: string | null;
  missing_task?: boolean;
  is_mine: boolean;
  waiting_reason: string | null;
  personalizable?: boolean;
  due_source?: string;
  estimated?: boolean;
}

export interface WorkflowProgress {
  id: string;
  name: string;
  description: string | null;
  status: string;
  due_date: string | null;
  template_name: string | null;
  total_steps: number;
  completed_steps: number;
  visible_steps: WorkflowStepProgress[];
  my_total_steps: number;
  my_completed_steps: number;
}

type RawWorkflowRow = {
  id: string;
  name: string | null;
  description: string | null;
  status: string;
  due_date: string | null;
  workflow_template_id: string | null;
  // Supabase typegen returns relationship selects as arrays even for to-one
  // FKs; widen to accept either shape since shapeWorkflowRow normalizes.
  workflow_templates:
    | { name: string }
    | { name: string }[]
    | null;
  student_workflow_steps: Array<{
    id: string;
    title: string | null;
    description: string | null;
    status: string;
    step_order: number | null;
    due_date: string | null;
    assigned_user_id: string | null;
    template_step_id: string;
    snapshot_json?: {visibility:string;dependency:string|null;dueSource:string;estimate:boolean;title:string;description:string|null} | null;
    linked_task: { id: string; owner_pending: boolean; status?: string; needs_attention?: boolean } | { id: string; owner_pending: boolean; status?: string; needs_attention?: boolean }[] | null;
    assignee:
      | { first_name: string | null; last_name: string | null }
      | { first_name: string | null; last_name: string | null }[]
      | null;
    workflow_template_steps:
      | {
          name: string;
          description: string | null;
          step_order: number;
          depends_on_step_id: string | null;
          visibility_scope: string;
        }
      | {
          name: string;
          description: string | null;
          step_order: number;
          depends_on_step_id: string | null;
          visibility_scope: string;
        }[]
      | null;
  }>;
};

export function shapeWorkflowRow(
  raw: RawWorkflowRow,
  allowedScopes: string[],
  viewerUserId?: string,
): WorkflowProgress {
  const templateMeta = Array.isArray(raw.workflow_templates)
    ? raw.workflow_templates[0]
    : raw.workflow_templates;

  const allSteps = raw.student_workflow_steps ?? [];
  const completedSteps = allSteps.filter(
    (s) => s.status === "completed" || s.status === "skipped",
  ).length;

  const visibleSteps: WorkflowStepProgress[] = allSteps
    .map((s) => {
      const tmpl = Array.isArray(s.workflow_template_steps)
        ? s.workflow_template_steps[0] ?? null
        : s.workflow_template_steps;
      const assignee = Array.isArray(s.assignee) ? s.assignee[0] : s.assignee;
      const assigneeName = assignee
        ? `${assignee.first_name ?? ""} ${assignee.last_name ?? ""}`.trim() ||
          null
        : null;
      const linked = Array.isArray(s.linked_task) ? s.linked_task[0] : s.linked_task;
      return {
        id: s.id,
        title: s.snapshot_json?.title ?? s.title ?? tmpl?.name ?? "Step",
        description: s.snapshot_json ? s.snapshot_json.description : s.description ?? tmpl?.description ?? null,
        status: s.status === "blocked" || linked?.owner_pending || linked?.needs_attention ? s.status : linked?.status ?? s.status,
        step_order: s.step_order ?? tmpl?.step_order ?? 0,
        due_date: s.due_date,
        depends_on_step_id: s.snapshot_json ? s.snapshot_json.dependency : tmpl?.depends_on_step_id ?? null,
        visibility_scope: s.snapshot_json?.visibility ?? tmpl?.visibility_scope ?? "staff",
        personalizable: !!s.snapshot_json, due_source:s.snapshot_json?.dueSource, estimated:s.snapshot_json?.estimate,
        assignee_name: assigneeName,
        missing_task: !s.linked_task || (Array.isArray(s.linked_task) && !s.linked_task.length),
        task_id: (() => { const linked = Array.isArray(s.linked_task) ? s.linked_task[0] : s.linked_task; return linked && !linked.owner_pending ? linked.id : null; })(),
        is_mine: s.assigned_user_id === viewerUserId,
        waiting_reason: s.status === "blocked" ? (() => {
          const prerequisite = allSteps.find(p => p.template_step_id === (s.snapshot_json ? s.snapshot_json.dependency : tmpl?.depends_on_step_id));
          const template = prerequisite && (Array.isArray(prerequisite.workflow_template_steps) ? prerequisite.workflow_template_steps[0] : prerequisite.workflow_template_steps);
          return template && allowedScopes.includes(prerequisite?.snapshot_json?.visibility ?? template.visibility_scope)
            ? `Waiting for ${prerequisite?.snapshot_json?.title ?? prerequisite?.title ?? template.name} to be completed.`
            : "Waiting for your counseling team to finish a prerequisite.";
        })() : linked?.needs_attention && !linked.owner_pending ? "A prerequisite was reopened. Your counselor must check this work." : null,
      };
    })
    .filter((s) => allowedScopes.includes(s.visibility_scope))
    .sort((a, b) => a.step_order - b.step_order);

  return {
    id: raw.id,
    name: raw.name ?? templateMeta?.name ?? "Workflow",
    description: raw.description,
    status: raw.status,
    due_date: raw.due_date,
    template_name: templateMeta?.name ?? null,
    total_steps: allSteps.length,
    completed_steps: completedSteps,
    visible_steps: visibleSteps,
    my_total_steps: visibleSteps.filter(s => s.is_mine).length,
    my_completed_steps: visibleSteps.filter(s => s.is_mine && ["completed", "skipped"].includes(s.status)).length,
  };
}

const WORKFLOW_SELECT = `
  id, name, description, status, due_date, workflow_template_id,
  workflow_templates(name),
  student_workflow_steps(
    id, title, description, status, step_order, due_date, assigned_user_id, template_step_id, snapshot_json,
    linked_task:tasks!linked_task_id(id, owner_pending, status, needs_attention),
    assignee:users!student_workflow_steps_assigned_user_id_fkey(first_name, last_name),
    workflow_template_steps!inner(name, description, step_order, depends_on_step_id, visibility_scope)
  )
`;

/** Staff view: full step visibility for a single student. */
export async function getStudentWorkflows(
  studentId: string,
): Promise<WorkflowProgress[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];

  const db = getDb();
  const { data } = await db
    .from("student_workflows")
    .select(WORKFLOW_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });

  return ((data ?? []) as RawWorkflowRow[]).map((row) =>
    shapeWorkflowRow(row, ["staff", "student", "family"]),
  );
}

/** Student portal: own workflows, only steps marked visible to student/family. */
export async function getMyWorkflows(): Promise<WorkflowProgress[]> {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];

  const { ctx, studentId, db } = resolved;
  const { data } = await db
    .from("student_workflows")
    .select(WORKFLOW_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });

  return ((data ?? []) as RawWorkflowRow[]).map((row) =>
    shapeWorkflowRow(row, ["student", "family"], ctx.dbUserId),
  );
}

/** Family portal: workflows for all children, family-visible steps only. */
export async function getFamilyWorkflows(): Promise<
  Array<{ student: { id: string; first_name: string; last_name: string }; workflows: WorkflowProgress[] }>
> {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];

  const { ctx, students, studentIds, db } = resolved;
  if (studentIds.length === 0) return [];

  const { data } = await db
    .from("student_workflows")
    .select(`student_id, ${WORKFLOW_SELECT}`)
    .eq("firm_id", ctx.firmId)
    .in("student_id", studentIds)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });

  const byStudent = new Map<string, WorkflowProgress[]>();
  for (const row of (data ?? []) as Array<RawWorkflowRow & { student_id: string }>) {
    const shaped = shapeWorkflowRow(row, ["family"], ctx.dbUserId);
    if (shaped.visible_steps.length === 0) continue;
    const list = byStudent.get(row.student_id) ?? [];
    list.push(shaped);
    byStudent.set(row.student_id, list);
  }

  return students
    .filter((s) => byStudent.has(s.id))
    .map((s) => ({
      student: { id: s.id, first_name: s.first_name, last_name: s.last_name },
      workflows: byStudent.get(s.id) ?? [],
    }));
}

// ---------------------------------------------------------------------------
// Portal notes (Phase 3): counselor notes shared with the family
// ---------------------------------------------------------------------------
export async function getPortalNotesForStudent() {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return [];
  const { ctx, studentId, db } = resolved;

  const { data } = await db
    .from("notes")
    .select("id, title, body, created_at")
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .in("visibility_scope", ["family", "firm"])
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(10);
  return data ?? [];
}

export async function getPortalNotesForFamily() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];
  const { ctx, familyId, studentIds, db } = resolved;

  let query = db
    .from("notes")
    .select("id, title, body, created_at, student_id, students(first_name)")
    .eq("firm_id", ctx.firmId)
    .in("visibility_scope", ["family", "firm"])
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(10);
  if (studentIds.length > 0) {
    query = query.or(
      `family_id.eq.${familyId},student_id.in.(${studentIds.join(",")})`
    );
  } else {
    query = query.eq("family_id", familyId);
  }
  const { data } = await query;
  return data ?? [];
}

/** Parent portal: the caller's children as select options. */
export async function getParentStudentsForSelect() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];
  return resolved.students.map((s) => ({
    id: s.id,
    name: `${s.first_name} ${s.last_name}`,
  }));
}

/** Parent portal: per-child financial profile for the family intake card. */
export async function getFamilyIntakeData() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];
  const { ctx, studentIds, db } = resolved;
  if (studentIds.length === 0) return [];

  const { data: profiles } = await db
    .from("student_profiles")
    // Explicit list: counselor-private fields never reach the portal.
    .select(
      "student_id, budget_range, financial_aid_interest, financial_aid_needed, citizenship_status, intake_submitted_at"
    )
    .eq("firm_id", ctx.firmId)
    .in("student_id", studentIds);
  const byStudent = new Map(
    (profiles ?? []).map((p) => [p.student_id, p])
  );

  return resolved.students.map((s) => {
    const p = byStudent.get(s.id);
    return {
      studentId: s.id,
      name: `${s.first_name} ${s.last_name}`,
      intakeSubmittedAt: p?.intake_submitted_at ?? null,
      financial: {
        sat_score: null,
        act_score: null,
        geographic_preferences: null,
        target_school_type: null,
        financial_aid_needed: p?.financial_aid_needed ?? null,
        financial_aid_interest: p?.financial_aid_interest ?? null,
        budget_range: p?.budget_range ?? null,
        citizenship_status: p?.citizenship_status ?? null,
        testing_summary_json: null,
        activities_json: null,
        awards_json: null,
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Application detail (Phase 5)
// ---------------------------------------------------------------------------
export async function getApplicationById(id: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;

  const db = getDb();
  const { data: app } = await db
    .from("applications")
    .select(
      `id, application_type, stage, deadline_at, submitted_at, decision_at,
       decision_result, decision_revision, financial_aid_required, checklist_json,
       cost_of_attendance, student_college_id, student_id, college_id,
       students(id, first_name, last_name, graduation_year,
                families(state_region)),
       colleges(id, name, city, state_region, application_platform,
                tuition_in_state, tuition_out_state, net_price_avg),
       student_colleges(id, category, round_type, intended_major, deposit_status),
       aid_awards(id, kind, name, annual_amount, renewable, notes)`
    )
    .eq("id", id)
    .eq("firm_id", ctx.firmId)
    .maybeSingle();
  if (!app) return null;

  // Scoped staff only see their assigned students' applications.
  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && !scopedIds.includes(app.student_id)) return null;

  const [essays, workflows, firm] = await Promise.all([
    db
      .from("essay_drafts")
      .select(
        "id, title, essay_type, status, visibility_scope, current_version_number, updated_at"
      )
      .eq("firm_id", ctx.firmId)
      .or(
        `application_id.eq.${app.id},student_college_id.eq.${app.student_college_id}`
      )
      .order("updated_at", { ascending: false }),
    db
      .from("student_workflows")
      .select("id, name, status")
      .eq("firm_id", ctx.firmId)
      .eq("student_college_id", app.student_college_id)
      .limit(3),
    db.from("firms").select("timezone").eq("id",ctx.firmId).single(),
  ]);

  // Essays not yet linked to any college, offered for linking on the page.
  const { data: unlinkedEssays } = await db
    .from("essay_drafts")
    .select("id, title, essay_type")
    .eq("firm_id", ctx.firmId)
    .eq("student_id", app.student_id)
    .is("student_college_id", null)
    .is("application_id", null)
    .order("updated_at", { ascending: false });

  return {
    ...app,
    today: firmTodayIso(Date.now(),firm.data?.timezone || "America/New_York"),
    essays: essays.data ?? [],
    supplementWorkflows: workflows.data ?? [],
    unlinkedEssays: unlinkedEssays ?? [],
  };
}

/** Student portal: one essay, own student only, portal-visible scopes only. */
export async function getStudentEssayById(id: string) {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return null;
  const { ctx, studentId, db } = resolved;

  const { data } = await db
    .from("essay_drafts")
    .select(
      `id, student_id, title, essay_type, status, prompt_text, prompt_analysis, body, word_count_target,
       word_count_limit, character_count_limit, library_prompt_snapshot, student_college_id, current_version_number, visibility_scope, updated_at`
    )
    .eq("id", id)
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .in("visibility_scope", ["student", "family", "firm"])
    .maybeSingle();
  if (!data) return null;

  // The page header says which college the essay is for.
  let collegeName: string | null = null;
  if (data.student_college_id) {
    const { data: link } = await db
      .from("student_colleges")
      .select("colleges(name)")
      .eq("id", data.student_college_id)
      .eq("firm_id", ctx.firmId)
      .eq("student_id", studentId)
      .maybeSingle();
    const college = (Array.isArray(link?.colleges) ? link.colleges[0] : link?.colleges) as
      | { name: string }
      | null
      | undefined;
    collegeName = college?.name ?? null;
  }
  return { ...data, college_name: collegeName };
}

/** Recommendation-letter tracking rows for one student (staff view). */
export async function getRecommendersForStudent(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const db = getDb();
  const { data } = await db
    .from("recommenders")
    .select("id, name, role_title, email, status, notes")
    .eq("firm_id", ctx.firmId)
    .eq("student_id", studentId)
    .order("created_at", { ascending: true });
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Family progress view (Phase 6.4): the "where does everything stand" data
// ---------------------------------------------------------------------------
export async function getFamilyProgressData() {
  const resolved = await resolveParentForPortal();
  if (!resolved) return [];
  const { ctx, students, studentIds, db } = resolved;
  if (studentIds.length === 0) return [];

  const { data: apps } = await db
    .from("applications")
    .select(
      `id, student_id, application_type, stage, deadline_at, submitted_at,
       decision_result, checklist_json, colleges(name)`
    )
    .eq("firm_id", ctx.firmId)
    .in("student_id", studentIds)
    .order("deadline_at", { ascending: true, nullsFirst: false });

  const appsByStudent = new Map<string, Array<Record<string, unknown>>>();
  for (const app of apps ?? []) {
    const checklist = parseChecklist(app.checklist_json) ?? [];
    const college = (app as Record<string, unknown>).colleges as
      | { name: string }
      | { name: string }[]
      | null;
    const list = appsByStudent.get(app.student_id) ?? [];
    list.push({
      id: app.id,
      application_type: app.application_type,
      stage: app.stage,
      deadline_at: app.deadline_at,
      submitted_at: app.submitted_at,
      decision_result: app.decision_result,
      checklist_done: checklist.filter((c) => c.done).length,
      checklist_total: checklist.length,
      college_name: Array.isArray(college)
        ? (college[0]?.name ?? "College")
        : (college?.name ?? "College"),
    });
    appsByStudent.set(app.student_id, list);
  }

  return students.map((s) => ({
    student: { id: s.id, first_name: s.first_name, last_name: s.last_name },
    applications: appsByStudent.get(s.id) ?? [],
  }));
}

// ---------------------------------------------------------------------------
// Waiting-work signals (fix plan 8.2) + Today agenda (8.3)
// ---------------------------------------------------------------------------

/**
 * Unread-message count for the nav badge, in all three shells. Staff see the
 * firm inbox (matching /messages); portal roles see their participant
 * conversations. Bounded scan — the badge caps at 99 anyway.
 */
export async function getUnreadMessageCount(): Promise<number> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return 0;
  const db = getDb();

  let conversationIds: string[];
  if (isStaffRole(ctx.role)) {
    const { data } = await db
      .from("conversations")
      .select("id")
      .eq("firm_id", ctx.firmId)
      .order("updated_at", { ascending: false })
      .limit(100);
    conversationIds = (data ?? []).map((c) => c.id);
  } else {
    const { data } = await db
      .from("conversation_participants")
      .select("conversation_id, conversations!inner(firm_id)")
      .eq("user_id", ctx.dbUserId)
      .eq("conversations.firm_id", ctx.firmId)
      .limit(100);
    conversationIds = (data ?? []).map((c) => c.conversation_id);
  }
  if (conversationIds.length === 0) return 0;

  const { data: messages } = await db
    .from("messages")
    .select("id, message_reads(user_id)")
    .in("conversation_id", conversationIds)
    .neq("sender_user_id", ctx.dbUserId)
    .is("deleted_at", null)
    .order("sent_at", { ascending: false })
    .limit(300);

  return (messages ?? []).filter(
    (m) =>
      !((m as { message_reads: { user_id: string }[] | null }).message_reads ??
        []).some((r) => r.user_id === ctx.dbUserId)
  ).length;
}

export interface AgendaItem {
  dateOnly?: string | null;
  id: string;
  kind: "task" | "meeting" | "deadline";
  title: string;
  subtitle: string | null;
  href: string;
  at: string | null;
  overdue: boolean;
}

/**
 * The "Today" panel (fix plan 8.3): due/overdue tasks, today's meetings,
 * and application deadlines inside 7 days — as actionable linked items,
 * replacing the bare Due Today / Overdue counts as the morning screen.
 * Firm-scoped, matching the rest of the dashboard.
 */
export async function getTodayAgenda(): Promise<AgendaItem[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];
  const scopedIds = await getAssignedStudentIds(ctx);
  const db = getDb();

  const now = new Date();
  const {data:firm}=await db.from("firms").select("timezone").eq("id",ctx.firmId).single();
  const bounds=calendarDayBounds(now.getTime(),firm?.timezone || "America/New_York");
  const endOfDay = new Date(Date.parse(bounds.end)-1);
  const in7Days = new Date(now.getTime() + 7 * 24 * 3600 * 1000);

  let taskQuery = db
      .from("tasks")
      .select("id, title, due_at, due_on, students(first_name, last_name)")
      .eq("firm_id", ctx.firmId)
      .in("status", TASK_OPEN_STATUSES)
      .is("archived_at", null).eq("owner_pending", false)
      .lte("due_at", endOfDay.toISOString())
      .order("due_at", { ascending: true })
      .limit(10);
  if (scopedIds !== null) {
    const own = `and(student_id.is.null,or(assigned_user_id.eq.${ctx.dbUserId},created_by_user_id.eq.${ctx.dbUserId}))`;
    taskQuery = taskQuery.or(scopedIds.length ? `student_id.in.(${scopedIds.join(",")}),${own}` : own);
  }
  const [tasks, meetings, deadlines] = await Promise.all([
    taskQuery,
    db
      .from("meetings")
      .select("id, title, scheduled_start_at")
      .eq("firm_id", ctx.firmId)
      .gte("scheduled_start_at", new Date(now).toISOString())
      .lte("scheduled_start_at", endOfDay.toISOString())
      .order("scheduled_start_at", { ascending: true })
      .limit(10),
    db
      .from("applications")
      .select(
        "id, deadline_at, application_type, colleges(name), students(first_name, last_name)"
      )
      .eq("firm_id", ctx.firmId)
      .not("stage", "in", "(submitted,under_review,decision_received,withdrawn)")
      .gte("deadline_at", now.toISOString())
      .lte("deadline_at", in7Days.toISOString())
      .order("deadline_at", { ascending: true })
      .limit(10),
  ]);

  const items: AgendaItem[] = [];
  type Name = { first_name: string; last_name: string } | null;
  const nameOf = (v: Name | Name[] | null) => {
    const n = Array.isArray(v) ? v[0] : v;
    return n ? `${n.first_name} ${n.last_name}` : null;
  };

  for (const t of tasks.data ?? []) {
    items.push({
      id: t.id,
      kind: "task",
      title: t.title,
      subtitle: nameOf(t.students as Name | Name[] | null),
      href: taskPath(t.id, "staff"),
      at: t.due_at,
      dateOnly: t.due_on,
      overdue: !!t.due_at && new Date(t.due_at) < now,
    });
  }
  for (const m of meetings.data ?? []) {
    items.push({
      id: m.id,
      kind: "meeting",
      title: m.title,
      subtitle: null,
      href: "/calendar",
      at: m.scheduled_start_at,
      overdue: false,
    });
  }
  for (const a of deadlines.data ?? []) {
    const college = Array.isArray(a.colleges) ? a.colleges[0] : a.colleges;
    items.push({
      id: a.id,
      kind: "deadline",
      title: `${(college as { name: string } | null)?.name ?? "Application"} due`,
      subtitle: nameOf(a.students as Name | Name[] | null),
      href: `/applications/${a.id}`,
      at: a.deadline_at,
      overdue: false,
    });
  }
  return items;
}

// ---------------------------------------------------------------------------
// White-labeling (fix plan 9.2)
// ---------------------------------------------------------------------------

export interface FirmBranding {
  firmName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
}

/** Firm branding for the shells: configured in Settings since Phase 0,
 * rendered since Phase 9. */
export async function getFirmBranding(): Promise<FirmBranding> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { firmName: null, logoUrl: null, primaryColor: null };
  const db = getDb();
  const [{ data: settings }, { data: firm }] = await Promise.all([
    db
      .from("firm_settings")
      .select("branding_logo_url, primary_color")
      .eq("firm_id", ctx.firmId)
      .maybeSingle(),
    db.from("firms").select("name").eq("id", ctx.firmId).maybeSingle(),
  ]);
  return {
    firmName: firm?.name ?? null,
    logoUrl: settings?.branding_logo_url ?? null,
    primaryColor: settings?.primary_color ?? null,
  };
}

// ---------------------------------------------------------------------------
// Service agreements (fix plan 10.1)
// ---------------------------------------------------------------------------

/**
 * Today on the firm's calendar (YYYY-MM-DD). All-day dates such as billing
 * due dates and application deadlines compare against this, not UTC.
 */
export const getFirmTodayIso = cache(async (): Promise<string> => {
  const timezone = await getFirmTimezone();
  return timezone ? firmTodayIso(Date.now(), timezone) : new Date().toISOString().slice(0, 10);
});

/** The signed-in user's firm timezone (null when signed out). */
export const getFirmTimezone = cache(async (): Promise<string | null> => {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;
  const { data } = await getDb().from("firms").select("timezone").eq("id", ctx.firmId).maybeSingle();
  return data?.timezone || "America/New_York";
});

/** Billing dates use the firm's calendar on every authenticated surface. */
export const getBillingTodayIso = getFirmTodayIso;

export async function getAgreementTemplates() {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const db = getDb();
  const { data } = await db
    .from("agreement_templates")
    .select("id, name, body, is_active, updated_at")
    .eq("firm_id", ctx.firmId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  return data ?? [];
}

/** Staff-only configuration summary for the proposal conversion dialog. */
export async function getProposalAgreementDefault() {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return null;
  const db = getDb();
  const { data: settings } = await db.from("firm_settings").select("proposal_agreement_template_id").eq("firm_id", ctx.firmId).maybeSingle();
  if (!settings?.proposal_agreement_template_id) return null;
  const { data } = await db.from("agreement_templates").select("id, name, body").eq("firm_id", ctx.firmId)
    .eq("id", settings.proposal_agreement_template_id).eq("is_active", true).maybeSingle();
  if (!data) return null;
  return { id: data.id as string, name: data.name as string,
    needsServiceEndDate: /\{\{\s*service_end_date\s*\}\}/.test(data.body),
    needsRefundDeadline: /\{\{\s*refund_deadline\s*\}\}/.test(data.body) };
}

export interface AgreementInstallment {
  installment_number: number;
  label: string;
  amount_cents: number;
  is_retainer: boolean;
  due_on: string | null;
}

export interface AgreementSummary {
  id: string;
  title: string;
  status: string;
  sent_at: string;
  completed_at: string | null;
  signed_document_id: string | null;
  signed_roles: string[];
  /** Fee terms (12.2); null when the agreement was sent without them. */
  total_fee_cents: number | null;
  retainer_cents: number | null;
  installments: AgreementInstallment[];
  /**
   * Secure signing link token (12.7); null once voided. Staff render the
   * copyable URL from it. The portal list carries it too — it is the
   * signed-in parent's own link — but does not render it.
   */
  signing_token: string | null;
}

interface AgreementSummaryRow {
  id: string;
  title: string;
  status: string;
  sent_at: string;
  completed_at: string | null;
  signed_document_id: string | null;
  total_fee_cents: number | null;
  retainer_cents: number | null;
  invoice_not_before_execution: boolean;
  firms: { timezone: string | null } | { timezone: string | null }[] | null;
  signing_token: string | null;
  agreement_signatures?: { signer_role: string }[];
  agreement_installments?: AgreementInstallment[];
}

/** Shared row→summary mapping for the staff and portal agreement lists. */
function toAgreementSummary(a: AgreementSummaryRow): AgreementSummary {
  const firm = Array.isArray(a.firms) ? a.firms[0] : a.firms;
  return {
    id: a.id,
    title: a.title,
    status: a.status,
    sent_at: a.sent_at,
    completed_at: a.completed_at,
    signed_document_id: a.signed_document_id,
    signed_roles: (a.agreement_signatures ?? []).map((s) => s.signer_role),
    total_fee_cents: a.total_fee_cents,
    retainer_cents: a.retainer_cents,
    installments: agreementInstallmentsAfterExecution([...(a.agreement_installments ?? [])], a.completed_at,
      a.invoice_not_before_execution, firm?.timezone || "America/New_York").sort(
      (x, y) => x.installment_number - y.installment_number
    ),
    signing_token: a.signing_token ?? null,
  };
}

const AGREEMENT_SUMMARY_SELECT =
  "id, title, status, sent_at, completed_at, signed_document_id, " +
  "total_fee_cents, retainer_cents, invoice_not_before_execution, firms:firm_id(timezone), signing_token, agreement_signatures(signer_role), " +
  "agreement_installments(installment_number, label, amount_cents, is_retainer, due_on)";

export async function getFamilyAgreements(
  familyId: string
): Promise<AgreementSummary[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const db = getDb();
  const { data } = await db
    .from("service_agreements")
    .select(AGREEMENT_SUMMARY_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("family_id", familyId)
    .order("sent_at", { ascending: false });
  return ((data ?? []) as unknown as AgreementSummaryRow[]).map(
    toAgreementSummary
  );
}

/** Parent portal: agreements for the caller's families. */
export async function getPortalAgreements(): Promise<AgreementSummary[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || ctx.role !== "parent_guardian") return [];
  const db = getDb();
  const { data: memberships } = await db
    .from("family_members")
    .select("family_id")
    .eq("firm_id", ctx.firmId)
    .eq("user_id", ctx.dbUserId);
  const familyIds = (memberships ?? []).map((m) => m.family_id);
  if (familyIds.length === 0) return [];

  const { data } = await db
    .from("service_agreements")
    .select(AGREEMENT_SUMMARY_SELECT)
    .eq("firm_id", ctx.firmId)
    .in("family_id", familyIds)
    .neq("status", "voided")
    .order("sent_at", { ascending: false });
  return ((data ?? []) as unknown as AgreementSummaryRow[]).map(
    toAgreementSummary
  );
}

export interface PortalAgreementDetail {
  id: string;
  family_id: string;
  title: string;
  status: string;
  body_snapshot: string;
  document_hash: string;
  sent_at: string;
  completed_at: string | null;
  total_fee_cents: number | null;
  retainer_cents: number | null;
  invoice_not_before_execution: boolean;
  agreement_signatures: {
    signer_role: string;
    signed_name: string;
    signed_at: string;
  }[];
  agreement_installments: AgreementInstallment[];
}

/** Full agreement for the portal signing page — participants only. */
export async function getPortalAgreementById(
  agreementId: string
): Promise<PortalAgreementDetail | null> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || ctx.role !== "parent_guardian") return null;
  const db = getDb();
  const { data } = await db
    .from("service_agreements")
    .select(
      "id, family_id, title, status, body_snapshot, document_hash, sent_at, completed_at, " +
        "total_fee_cents, retainer_cents, invoice_not_before_execution, firms:firm_id(timezone), " +
        "agreement_signatures(signer_role, signed_name, signed_at), " +
        "agreement_installments(installment_number, label, amount_cents, is_retainer, due_on)"
    )
    .eq("id", agreementId)
    .eq("firm_id", ctx.firmId)
    .maybeSingle();
  const agreement = data as unknown as (PortalAgreementDetail & { firms: { timezone: string | null } | { timezone: string | null }[] | null }) | null;
  if (!agreement) return null;

  const { data: membership } = await db
    .from("family_members")
    .select("id")
    .eq("firm_id", ctx.firmId)
    .eq("family_id", agreement.family_id)
    .eq("user_id", ctx.dbUserId)
    .maybeSingle();
  if (!membership) return null;
  const { firms, ...detail } = agreement;
  const firm = Array.isArray(firms) ? firms[0] : firms;
  return { ...detail, agreement_installments: agreementInstallmentsAfterExecution(detail.agreement_installments ?? [],
    detail.completed_at, detail.invoice_not_before_execution, firm?.timezone || "America/New_York") };
}

// ---------------------------------------------------------------------------
// Client proposals (migration 00051)
// ---------------------------------------------------------------------------
// Staff-only: `proposalAccessAllowed` decides who sees which proposal
// (owners/admins every one, a counselor their own), and both readers below
// apply it — the list by scoping its query, the detail through
// requireProposalAccess — so a UUID never reaches further than the list.

export interface ProposalSummary {
  id: string;
  title: string;
  /** Derived for display (expired / agreement states); never stored. */
  display_status: ProposalDisplayStatus;
  parent_name: string;
  student_name: string;
  graduation_year: number;
  discounted_cost_cents: number;
  valid_until: string;
  /** Firm-local calendar date (YYYY-MM-DD) it was last emailed, if ever. */
  sent_on: string | null;
  /** Who wrote it — owners and admins see every counselor's proposals. */
  author_name: string | null;
}

/** Stored statuses the list can be filtered by. */
const PROPOSAL_STATUS_FILTERS = new Set<string>(PROPOSAL_STATUSES);

/**
 * The proposals list. Returns null when the caller may not see proposals
 * at all (the page 404s rather than rendering an empty table).
 */
export async function getProposals(filters?: {
  status?: string;
  search?: string;
  page?: number;
}): Promise<(Paginated<ProposalSummary> & { firmWide: boolean }) | null> {
  const page = resolvePage(filters?.page);
  const ctx = await resolveUserAndFirm();
  if (!ctx || !proposalAccessAllowed({ role: ctx.role, isAuthor: true })) {
    return null;
  }
  // Owners/admins see the whole firm's; anyone else only what they wrote.
  const firmWide = proposalAccessAllowed({ role: ctx.role, isAuthor: false });

  const db = getDb();
  const { from, to } = pageBounds(page, LIST_PAGE_SIZE);
  let query = db
    .from("proposals")
    .select(
      "id, title, status, parent_first_name, parent_last_name, student_first_name, " +
        "student_last_name, graduation_year, discounted_cost_cents, valid_until, " +
        "sent_at, " +
        "service_agreements:agreement_id(id, status, family_id), " +
        "author:created_by_user_id(first_name, last_name)",
      { count: "exact" }
    )
    .eq("firm_id", ctx.firmId)
    .order("created_at", { ascending: false });
  if (!firmWide) query = query.eq("created_by_user_id", ctx.dbUserId);
  if (filters?.status && PROPOSAL_STATUS_FILTERS.has(filters.status)) {
    query = query.eq("status", filters.status);
  }
  if (filters?.search) {
    const term = filters.search.replace(/[%,()]/g, " ").trim();
    if (term) {
      query = query.or(
        `parent_first_name.ilike.%${term}%,parent_last_name.ilike.%${term}%,` +
          `student_first_name.ilike.%${term}%,student_last_name.ilike.%${term}%,` +
          `title.ilike.%${term}%`
      );
    }
  }

  const [{ data, error, count }, { data: firm }] = await Promise.all([
    query.range(from, to),
    db.from("firms").select("timezone").eq("id", ctx.firmId).maybeSingle(),
  ]);
  assertNoQueryError(error, "getProposals");
  const timezone = firm?.timezone || "America/New_York";
  const todayIso = firmTodayIso(Date.now(), timezone);

  type Row = Pick<
    ProposalRow,
    | "id"
    | "title"
    | "status"
    | "parent_first_name"
    | "parent_last_name"
    | "student_first_name"
    | "student_last_name"
    | "graduation_year"
    | "discounted_cost_cents"
    | "valid_until"
    | "sent_at"
  > & {
    service_agreements: unknown;
    author:
      | { first_name: string; last_name: string }
      | { first_name: string; last_name: string }[]
      | null;
  };
  const rows = ((data ?? []) as unknown as Row[]).map((p) => {
    const author = Array.isArray(p.author) ? p.author[0] : p.author;
    return {
      id: p.id,
      title: p.title,
      display_status: proposalDisplayStatus(
        {
          status: p.status,
          valid_until: p.valid_until,
          agreement_status: unwrapLinkedAgreement(p.service_agreements)?.status,
        },
        todayIso
      ),
      parent_name: parentFullName(p),
      student_name: studentFullName(p),
      graduation_year: p.graduation_year,
      discounted_cost_cents: p.discounted_cost_cents,
      valid_until: p.valid_until,
      sent_on: p.sent_at ? firmTodayIso(Date.parse(p.sent_at), timezone) : null,
      author_name: author ? `${author.first_name} ${author.last_name}`.trim() : null,
    };
  });
  return { rows, total: count ?? 0, page, pageSize: LIST_PAGE_SIZE, firmWide };
}

export interface ProposalDetail {
  proposal: AuthorizedProposal;
  /** What the client is shown — the staff preview renders exactly this. */
  view: ProposalView;
  displayStatus: ProposalDisplayStatus;
  /** Firm-local calendar date the statuses and warnings were computed for. */
  todayIso: string;
  /** IANA zone, so the page shows timestamps as firm-local dates too. */
  firmTimezone: string;
  author: { name: string } | null;
  /** The household this prospect became (or already was). */
  family: { id: string; household_name: string } | null;
  /** Client intake (a new household) is an owner/admin action (fix plan 7.1). */
  canCreateFamily: boolean;
}

/** One proposal for the staff detail and edit pages, or null (404). */
export async function getProposalById(
  proposalId: string
): Promise<ProposalDetail | null> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !UUID_RE.test(proposalId)) return null;
  const db = getDb();
  let proposal: AuthorizedProposal;
  try {
    proposal = await requireProposalAccess(db, ctx, proposalId);
  } catch (e) {
    if (e instanceof AuthorizationError) return null;
    throw e;
  }

  const [{ data: firm }, { data: author }, { data: family }] = await Promise.all([
    db.from("firms").select("timezone").eq("id", ctx.firmId).maybeSingle(),
    db
      .from("users")
      .select("first_name, last_name")
      .eq("id", proposal.created_by_user_id)
      .maybeSingle(),
    proposal.family_id
      ? db
          .from("families")
          .select("id, household_name")
          .eq("id", proposal.family_id)
          .eq("firm_id", ctx.firmId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const firmTimezone = (firm?.timezone as string | undefined) || "America/New_York";
  const todayIso = firmTodayIso(Date.now(), firmTimezone);

  return {
    proposal,
    view: toProposalView(proposal),
    displayStatus: proposalDisplayStatus(
      {
        status: proposal.status,
        valid_until: proposal.valid_until,
        agreement_status: proposal.agreement?.status,
      },
      todayIso
    ),
    todayIso,
    firmTimezone,
    author: author
      ? { name: `${author.first_name} ${author.last_name}`.trim() }
      : null,
    family: family ?? null,
    canCreateFamily: ctx.role === "firm_owner" || ctx.role === "firm_admin",
  };
}

/**
 * Firm-local "today" for the new-proposal form's defaults and validation
 * (the same date the save action validates against), or null when the
 * caller may not write proposals.
 */
export async function getProposalFormContext(): Promise<{
  todayIso: string;
} | null> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !proposalAccessAllowed({ role: ctx.role, isAuthor: true })) {
    return null;
  }
  const { data: firm } = await getDb()
    .from("firms")
    .select("timezone")
    .eq("id", ctx.firmId)
    .maybeSingle();
  return {
    todayIso: firmTodayIso(Date.now(), firm?.timezone || "America/New_York"),
  };
}

// ---------------------------------------------------------------------------
// Engagement invoices (fix plan 12.3)
// ---------------------------------------------------------------------------

/** One entry of an invoice's payments ledger (card via Stripe, or manual). */
export interface InvoicePaymentRow {
  id: string;
  amount_cents: number;
  method: string;
  reference: string | null;
  paid_at: string;
  /** The parent who paid online, when known. */
  paid_by_name: string | null;
  /** The staff member who recorded a manual payment. */
  recorded_by_name: string | null;
}

/** One write-down against an invoice, always with a reason. */
export interface InvoiceCreditRow {
  id: string;
  amount_cents: number;
  reason: string;
  created_at: string;
  created_by_name: string | null;
}

export interface InvoiceSummary {
  id: string;
  agreement_id: string;
  family_id: string;
  invoice_number: string;
  amount_cents: number;
  status: string;
  due_on: string;
  issued_at: string;
  /** Set when the invoice settles in full (payment or credit). */
  paid_at: string | null;
  document_id: string | null;
  /** The installment line this invoice bills. */
  label: string;
  /** Settled totals (migration 00042) and what is still owed. */
  paid_cents: number;
  credited_cents: number;
  balance_cents: number;
  void_reason: string | null;
  voided_at: string | null;
  payments: InvoicePaymentRow[];
  credits: InvoiceCreditRow[];
}

interface NameRef {
  first_name: string;
  last_name: string;
}

interface InvoiceRow {
  id: string;
  agreement_id: string;
  family_id: string;
  invoice_number: string;
  amount_cents: number;
  status: string;
  due_on: string;
  issued_at: string;
  paid_at: string | null;
  document_id: string | null;
  paid_cents: number | null;
  credited_cents: number | null;
  void_reason: string | null;
  voided_at: string | null;
  installment: { label: string } | { label: string }[] | null;
  payments:
    | {
        id: string;
        amount_cents: number;
        method: string;
        reference: string | null;
        paid_at: string;
        paid_by: NameRef | NameRef[] | null;
        recorded_by: NameRef | NameRef[] | null;
      }[]
    | null;
  invoice_credits:
    | {
        id: string;
        amount_cents: number;
        reason: string;
        created_at: string;
        created_by: NameRef | NameRef[] | null;
      }[]
    | null;
}

/**
 * Shared by the staff family page, both portal surfaces, and the secure
 * signing link loader, so every reader sees one invoice shape.
 */
export const INVOICE_SUMMARY_SELECT =
  "id, agreement_id, family_id, invoice_number, amount_cents, status, due_on, issued_at, " +
  "paid_at, document_id, paid_cents, credited_cents, void_reason, voided_at, " +
  "installment:installment_id(label), " +
  "payments(id, amount_cents, method, reference, paid_at, " +
  "paid_by:paid_by_user_id(first_name, last_name), " +
  "recorded_by:recorded_by_user_id(first_name, last_name)), " +
  "invoice_credits(id, amount_cents, reason, created_at, " +
  "created_by:created_by_user_id(first_name, last_name))";

function refName(v: NameRef | NameRef[] | null | undefined): string | null {
  const r = Array.isArray(v) ? v[0] : v;
  return r ? `${r.first_name} ${r.last_name}` : null;
}

export function toInvoiceSummary(input: unknown): InvoiceSummary {
  const row = input as InvoiceRow;
  const installment = Array.isArray(row.installment)
    ? row.installment[0]
    : row.installment;
  const paid = row.paid_cents ?? 0;
  const credited = row.credited_cents ?? 0;
  return {
    id: row.id,
    agreement_id: row.agreement_id,
    family_id: row.family_id,
    invoice_number: row.invoice_number,
    amount_cents: row.amount_cents,
    status: row.status,
    due_on: row.due_on,
    issued_at: row.issued_at,
    paid_at: row.paid_at,
    document_id: row.document_id,
    label: installment?.label ?? "Installment",
    paid_cents: paid,
    credited_cents: credited,
    balance_cents: invoiceBalanceCents({
      status: row.status,
      amount_cents: row.amount_cents,
      paid_cents: paid,
      credited_cents: credited,
    }),
    void_reason: row.void_reason ?? null,
    voided_at: row.voided_at ?? null,
    payments: (row.payments ?? [])
      .map((p) => ({
        id: p.id,
        amount_cents: p.amount_cents,
        method: p.method,
        reference: p.reference ?? null,
        paid_at: p.paid_at,
        paid_by_name: refName(p.paid_by),
        recorded_by_name: refName(p.recorded_by),
      }))
      .sort((a, b) => a.paid_at.localeCompare(b.paid_at)),
    credits: (row.invoice_credits ?? [])
      .map((c) => ({
        id: c.id,
        amount_cents: c.amount_cents,
        reason: c.reason,
        created_at: c.created_at,
        created_by_name: refName(c.created_by),
      }))
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
  };
}

/** Staff: a family's invoices, newest agreement first, oldest line first. */
export async function getFamilyInvoices(
  familyId: string
): Promise<InvoiceSummary[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const db = getDb();
  const { data } = await db
    .from("invoices")
    .select(INVOICE_SUMMARY_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("family_id", familyId)
    .order("invoice_number", { ascending: true });
  return (data ?? []).map(toInvoiceSummary);
}

/**
 * Parent portal: invoices for the caller's families. Void invoices stay in
 * the list marked Void (an invoice the household was told about must not
 * silently vanish); they carry no balance.
 */
export async function getPortalInvoices(): Promise<InvoiceSummary[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || ctx.role !== "parent_guardian") return [];
  const db = getDb();
  const { data: memberships } = await db
    .from("family_members")
    .select("family_id")
    .eq("firm_id", ctx.firmId)
    .eq("user_id", ctx.dbUserId);
  const familyIds = (memberships ?? []).map((m) => m.family_id);
  if (familyIds.length === 0) return [];

  const { data } = await db
    .from("invoices")
    .select(INVOICE_SUMMARY_SELECT)
    .eq("firm_id", ctx.firmId)
    .in("family_id", familyIds)
    .order("invoice_number", { ascending: true });
  return (data ?? []).map(toInvoiceSummary);
}

// ---------------------------------------------------------------------------
// Accounts receivable (fix plan 12.6)
// ---------------------------------------------------------------------------

export interface ReceivableFamilyRow extends ReceivablesSummary {
  family_id: string;
  household_name: string;
}

export interface AccountsReceivable {
  families: ReceivableFamilyRow[];
  totals: ReceivablesSummary;
  /** The `YYYY-MM-DD` the aging was computed against (UTC). */
  as_of: string;
}

/**
 * Staff AR view: who owes what, aged, per household. Reuses the roster
 * scoping pattern — role-scoped staff see only households containing an
 * assigned student; the counselor/class-year filters narrow to households
 * with a matching student. Void invoices are excluded; "overdue" is derived
 * from due_on at query time, never stored. Portal roles get nothing here:
 * parents see their own balance on the family dashboard, and students
 * never see family financials (deliberate — minors' portals carry no
 * billing surface at all).
 */
export async function getAccountsReceivable(filters?: {
  classYear?: string;
  counselorId?: string;
}): Promise<AccountsReceivable> {
  const today = await getBillingTodayIso();
  const empty: AccountsReceivable = {
    families: [],
    totals: summarizeReceivables([], today),
    as_of: today,
  };
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return empty;
  const db = getDb();

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return empty;

  // Student-side narrowing (scope ∩ counselor filter ∩ class year) resolves
  // to a family-id set first; invoices are then fetched per household.
  let studentIds: string[] | null = scopedIds;
  if (filters?.counselorId) {
    const { data } = await db
      .from("student_staff_assignments")
      .select("student_id")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", filters.counselorId);
    const ids = (data ?? []).map((r) => r.student_id);
    studentIds =
      studentIds === null ? ids : ids.filter((id) => studentIds!.includes(id));
    if (studentIds.length === 0) return empty;
  }

  let familyQuery = db
    .from("families")
    .select(
      studentIds === null && !filters?.classYear
        ? "id, household_name, students(id, graduation_year)"
        : "id, household_name, students!inner(id, graduation_year)"
    )
    .eq("firm_id", ctx.firmId);
  if (studentIds !== null) familyQuery = familyQuery.in("students.id", studentIds);
  if (filters?.classYear) {
    familyQuery = familyQuery.eq(
      "students.graduation_year",
      parseInt(filters.classYear)
    );
  }
  const { data: familyRows, error: familyError } = await familyQuery;
  assertNoQueryError(familyError, "getAccountsReceivable.families");
  const households = new Map<string, string>();
  for (const f of (familyRows ?? []) as unknown as Array<{
    id: string;
    household_name: string;
  }>) {
    households.set(f.id, f.household_name);
  }
  if (households.size === 0) return empty;

  const { data: invoices, error: invoiceError } = await db
    .from("invoices")
    .select("family_id, status, amount_cents, due_on, paid_at, paid_cents, credited_cents")
    .eq("firm_id", ctx.firmId)
    .in("family_id", Array.from(households.keys()))
    .neq("status", "void");
  assertNoQueryError(invoiceError, "getAccountsReceivable.invoices");

  const byFamily = new Map<string, ReceivableInvoice[]>();
  for (const inv of invoices ?? []) {
    const list = byFamily.get(inv.family_id) ?? [];
    list.push(inv);
    byFamily.set(inv.family_id, list);
  }

  // Only households that have ever been invoiced appear — a family without
  // fee terms has no receivable, not a zero one.
  const families: ReceivableFamilyRow[] = [];
  for (const [familyId, list] of byFamily) {
    families.push({
      family_id: familyId,
      household_name: households.get(familyId) ?? "Family",
      ...summarizeReceivables(list, today),
    });
  }
  // Most overdue first, then largest open balance, then name.
  families.sort(
    (a, b) =>
      b.oldest_overdue_days - a.oldest_overdue_days ||
      b.open_cents - a.open_cents ||
      a.household_name.localeCompare(b.household_name)
  );

  return {
    families,
    totals: summarizeReceivables(invoices ?? [], today),
    as_of: today,
  };
}

/**
 * Portal-invitation gate (fix plan 10.1): when the firm requires a signed
 * agreement, invitations stay blocked until this family has a completed one.
 */
export async function familyAgreementGate(
  db: SupabaseClient,
  firmId: string,
  familyId: string
): Promise<{ blocked: boolean }> {
  const { data: settings } = await db
    .from("firm_settings")
    .select("require_signed_agreement")
    .eq("firm_id", firmId)
    .maybeSingle();
  if (!settings?.require_signed_agreement) return { blocked: false };

  const { data: completed } = await db
    .from("service_agreements")
    .select("id")
    .eq("firm_id", firmId)
    .eq("family_id", familyId)
    .eq("status", "completed")
    .limit(1)
    .maybeSingle();
  return { blocked: !completed };
}

// ---------------------------------------------------------------------------
// Family progress report deliverable (fix plan 10.2)
// ---------------------------------------------------------------------------

/**
 * Point-in-time per-student progress report data. Family-safe content only
 * (it is the family deliverable): identity, workflow progress, applications
 * with checklist completion and decisions, and upcoming family-visible
 * meetings. Accessible to staff with access to the student AND to the
 * student/parents themselves.
 */
export async function getStudentProgressReportData(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;
  const db = getDb();
  const hiddenCoachTasks=await hiddenCoachingTaskIds(db,ctx);


  // Staff: assignment-scoped. Portal roles: only their own student(s).
  if (isStaffRole(ctx.role)) {
    const scopedIds = await getAssignedStudentIds(ctx);
    if (scopedIds !== null && !scopedIds.includes(studentId)) return null;
  } else {
    const relationship = await resolveStudentRelationship(db, ctx, studentId);
    if (relationship !== "own_student" && relationship !== "family_parent") {
      return null;
    }
  }

  const [studentRes, firmRes, appsRes, workflowsRes, meetingsRes, tasksRes] =
    await Promise.all([
      db
        .from("students")
        .select("id, first_name, last_name, graduation_year, school_name")
        .eq("id", studentId)
        .eq("firm_id", ctx.firmId)
        .maybeSingle(),
      db.from("firms").select("name").eq("id", ctx.firmId).maybeSingle(),
      db
        .from("applications")
        .select(
          "id, application_type, stage, deadline_at, submitted_at, decision_result, decision_at, checklist_json, colleges(name)"
        )
        .eq("firm_id", ctx.firmId)
        .eq("student_id", studentId)
        .order("deadline_at", { ascending: true, nullsFirst: false }),
      db
        .from("student_workflows")
        .select(
          "id, name, status, student_workflow_steps(id, status, visibility_scope)"
        )
        .eq("firm_id", ctx.firmId)
        .eq("student_id", studentId)
        .neq("status", "cancelled"),
      db
        .from("meetings")
        .select("id, title, scheduled_start_at, location_text")
        .eq("firm_id", ctx.firmId)
        .eq("student_id", studentId)
        .in("visibility_scope", ["student", "family", "firm"])
        .gte("scheduled_start_at", new Date().toISOString())
        .order("scheduled_start_at", { ascending: true })
        .limit(5),
      coachingTaskScope(db
        .from("tasks")
        .select("id, title, due_at, status"),hiddenCoachTasks)
        .eq("firm_id", ctx.firmId)
        .eq("student_id", studentId)
        .in("visibility_scope", ["student", "family", "firm"])
        .in("status", TASK_OPEN_STATUSES)
        .is("archived_at", null)
        .order("due_at", { ascending: true, nullsFirst: false })
        .limit(10),
    ]);

  if (!studentRes.data) return null;

  return {
    student: studentRes.data,
    firmName: firmRes.data?.name ?? "CounselWorks",
    generatedAt: new Date().toISOString(),
    applications: (appsRes.data ?? []).map((a) => {
      const checklist = parseChecklist(a.checklist_json) ?? [];
      const college = Array.isArray(a.colleges) ? a.colleges[0] : a.colleges;
      return {
        id: a.id,
        college_name:
          (college as { name: string } | null)?.name ?? "Unknown college",
        application_type: a.application_type,
        stage: a.stage,
        deadline_at: a.deadline_at,
        submitted_at: a.submitted_at,
        decision_result: a.decision_result,
        decision_at: a.decision_at,
        checklist_done: checklist.filter((c) => c.done).length,
        checklist_total: checklist.length,
      };
    }),
    workflows: (workflowsRes.data ?? []).map((w) => {
      const steps = (
        (w as {
          student_workflow_steps?: { status: string; visibility_scope: string }[];
        }).student_workflow_steps ?? []
      ).filter((s) => s.visibility_scope !== "staff");
      return {
        id: w.id,
        name: w.name,
        status: w.status,
        total: steps.length,
        completed: steps.filter(
          (s) => s.status === "completed" || s.status === "skipped"
        ).length,
      };
    }),
    meetings: meetingsRes.data ?? [],
    tasks: tasksRes.data ?? [],
  };
}

/**
 * Reports scoping + decision roster (fix plan 10.2): "where everyone
 * stands" — one row per decision-received application, filterable by class
 * year and counselor.
 */
export interface DecisionRosterRow {
  student_id: string;
  student_name: string;
  graduation_year: number;
  /** Links the roster to the college's scattergram (fix plan 13.2). */
  college_id: string | null;
  college_name: string;
  application_type: string;
  decision_result: string;
  decision_at: string | null;
  deposit_status: string | null;
}

export async function getDecisionRoster(filters?: {
  classYear?: string;
  counselorId?: string;
}): Promise<DecisionRosterRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const db = getDb();

  const scopedIds = await getAssignedStudentIds(ctx);
  if (scopedIds !== null && scopedIds.length === 0) return [];

  let counselorStudentIds: string[] | null = null;
  if (filters?.counselorId) {
    const { data } = await db
      .from("student_staff_assignments")
      .select("student_id")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", filters.counselorId);
    counselorStudentIds = (data ?? []).map((r) => r.student_id);
    if (counselorStudentIds.length === 0) return [];
  }

  let query = db
    .from("applications")
    .select(
      `id, application_type, decision_result, decision_at,
       students!inner(id, first_name, last_name, graduation_year),
       colleges(id, name),
       student_colleges(deposit_status)`
    )
    .eq("firm_id", ctx.firmId)
    .not("decision_result", "is", null)
    .order("decision_at", { ascending: false });
  if (scopedIds !== null) query = query.in("student_id", scopedIds);
  if (counselorStudentIds !== null) {
    query = query.in("student_id", counselorStudentIds);
  }
  if (filters?.classYear) {
    query = query.eq("students.graduation_year", parseInt(filters.classYear));
  }

  const { data } = await query;
  return (data ?? []).map((a) => {
    const student = (Array.isArray(a.students) ? a.students[0] : a.students) as {
      id: string;
      first_name: string;
      last_name: string;
      graduation_year: number;
    };
    const college = (Array.isArray(a.colleges) ? a.colleges[0] : a.colleges) as {
      id: string;
      name: string;
    } | null;
    const sc = (Array.isArray(a.student_colleges)
      ? a.student_colleges[0]
      : a.student_colleges) as { deposit_status: string | null } | null;
    return {
      student_id: student.id,
      student_name: `${student.first_name} ${student.last_name}`,
      graduation_year: student.graduation_year,
      college_id: college?.id ?? null,
      college_name: college?.name ?? "Unknown",
      application_type: a.application_type,
      decision_result: a.decision_result as string,
      decision_at: a.decision_at,
      deposit_status: sc?.deposit_status ?? null,
    };
  });
}

// ---------------------------------------------------------------------------
// Scattergrams / historical outcomes (fix plan 13.2)
// ---------------------------------------------------------------------------

const SCATTERGRAM_SELECT = `id, application_type, decision_result, decision_at, student_id, college_id,
  students!inner(id, first_name, last_name, graduation_year, gpa_unweighted, gpa_weighted,
    student_profiles(sat_score, act_score))`;

interface ScattergramSourceRow {
  id: string;
  application_type: string;
  decision_result: string;
  college_id: string;
  students: {
    id: string;
    first_name: string;
    last_name: string;
    graduation_year: number | null;
    gpa_unweighted: number | null;
    gpa_weighted: number | null;
    student_profiles:
      | { sat_score: number | null; act_score: number | null }
      | { sat_score: number | null; act_score: number | null }[]
      | null;
  };
}

function toOutcomePoint(
  row: ScattergramSourceRow,
  nameVisible: boolean
): OutcomePoint {
  const st = row.students;
  const profile = Array.isArray(st.student_profiles)
    ? st.student_profiles[0]
    : st.student_profiles;
  const gpa = gpaForPlot(st.gpa_unweighted, st.gpa_weighted);
  return {
    id: row.id,
    decision_result: row.decision_result,
    application_type: row.application_type,
    graduation_year: st.graduation_year,
    gpa: gpa?.value ?? null,
    gpa_scale: gpa?.scale ?? null,
    sat: profile?.sat_score ?? null,
    act: profile?.act_score ?? null,
    student_id: nameVisible ? st.id : null,
    student_name: nameVisible ? `${st.first_name} ${st.last_name}` : null,
  };
}

export interface CollegeScattergramData {
  points: OutcomePoint[];
  /** Distinct class years present, descending — the season filter. */
  classYears: number[];
}

/**
 * Staff: every decided application at one college across the whole firm —
 * the history that compounds each season. A scoped counselor sees all of
 * the firm's points (this is the same anonymized aggregate the portals get)
 * but a student's name only where they may access that student.
 */
export async function getCollegeScattergram(
  collegeId: string
): Promise<CollegeScattergramData> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role) || !UUID_RE.test(collegeId)) {
    return { points: [], classYears: [] };
  }
  const scopedIds = await getAssignedStudentIds(ctx);
  const visible = scopedIds === null ? null : new Set(scopedIds);

  const db = getDb();
  const { data, error } = await db
    .from("applications")
    .select(SCATTERGRAM_SELECT)
    .eq("firm_id", ctx.firmId)
    .eq("college_id", collegeId)
    .not("decision_result", "is", null)
    .order("decision_at", { ascending: false });
  assertNoQueryError(error, "getCollegeScattergram");

  const rows = (data ?? []) as unknown as ScattergramSourceRow[];
  const points = rows.map((r) =>
    toOutcomePoint(r, visible === null || visible.has(r.students.id))
  );
  const classYears = [
    ...new Set(
      points.map((p) => p.graduation_year).filter((y): y is number => y !== null)
    ),
  ].sort((a, b) => b - a);
  return { points, classYears };
}

export interface PortalCollegeOutcomes {
  /** collegeId → anonymized history (empty below the privacy floor) + the true count. */
  byCollege: Record<string, { points: OutcomePoint[]; total: number }>;
  /** studentId → the viewer's own student's plot position ("You are here"). */
  self: Record<
    string,
    { gpa: number | null; gpa_scale: "unweighted" | "weighted" | null; sat: number | null; act: number | null }
  >;
}

/**
 * Portal: the firm's anonymized decision history at each college on the
 * viewer's list(s). Rows carry outcome + scores only — no ids, names, or
 * class years (`anonymizeOutcomes`) — and a college's points are withheld
 * until it holds PORTAL_MIN_DECISIONS decisions. The caller has already
 * resolved which students the viewer may see; `studentIds` are theirs.
 */
async function getPortalCollegeOutcomes(
  db: SupabaseClient,
  firmId: string,
  studentIds: string[],
  collegeIds: string[]
): Promise<PortalCollegeOutcomes> {
  const result: PortalCollegeOutcomes = { byCollege: {}, self: {} };
  const ids = [...new Set(collegeIds.filter((id) => UUID_RE.test(id)))];
  if (studentIds.length === 0) return result;

  const [{ data: apps, error }, { data: own, error: ownError }] = await Promise.all([
    ids.length === 0
      ? Promise.resolve({ data: [], error: null })
      : db
          .from("applications")
          .select(SCATTERGRAM_SELECT)
          .eq("firm_id", firmId)
          .in("college_id", ids)
          .not("decision_result", "is", null),
    db
      .from("students")
      .select("id, gpa_unweighted, gpa_weighted, student_profiles(sat_score, act_score)")
      .eq("firm_id", firmId)
      .in("id", studentIds),
  ]);
  assertNoQueryError(error, "getPortalCollegeOutcomes");
  assertNoQueryError(ownError, "getPortalCollegeOutcomes.self");

  const grouped: Record<string, OutcomePoint[]> = {};
  for (const row of (apps ?? []) as unknown as ScattergramSourceRow[]) {
    (grouped[row.college_id] ??= []).push(toOutcomePoint(row, false));
  }
  for (const [collegeId, points] of Object.entries(grouped)) {
    result.byCollege[collegeId] = {
      total: points.length,
      points: portalHistoryVisible(points.length) ? anonymizeOutcomes(points) : [],
    };
  }

  for (const st of (own ?? []) as unknown as ScattergramSourceRow["students"][]) {
    const profile = Array.isArray(st.student_profiles)
      ? st.student_profiles[0]
      : st.student_profiles;
    const gpa = gpaForPlot(st.gpa_unweighted, st.gpa_weighted);
    result.self[st.id] = {
      gpa: gpa?.value ?? null,
      gpa_scale: gpa?.scale ?? null,
      sat: profile?.sat_score ?? null,
      act: profile?.act_score ?? null,
    };
  }
  return result;
}

/** Student portal: history for every college on the student's own list. */
export async function getStudentCollegeOutcomes(
  collegeIds: string[]
): Promise<PortalCollegeOutcomes> {
  const resolved = await resolveStudentForPortal();
  if (!resolved) return { byCollege: {}, self: {} };
  const { ctx, studentId, db } = resolved;
  return getPortalCollegeOutcomes(db, ctx.firmId, [studentId], collegeIds);
}

/** Family portal: history for every college on the household's lists. */
export async function getParentCollegeOutcomes(
  collegeIds: string[]
): Promise<PortalCollegeOutcomes> {
  const resolved = await resolveParentForPortal();
  if (!resolved) return { byCollege: {}, self: {} };
  const { ctx, studentIds, db } = resolved;
  return getPortalCollegeOutcomes(db, ctx.firmId, studentIds, collegeIds);
}

// ---------------------------------------------------------------------------
// Essay coaching feedback + prompt bank (fix plan 10.3)
// ---------------------------------------------------------------------------

export interface EssayFeedbackRow {
  id: string;
  version_number: number;
  body: string;
  quoted_text: string | null;
  resolved_at: string | null;
  created_at: string;
  author_name: string;
  author_is_staff: boolean;
  /** True when the signed-in reader wrote this comment. */
  author_is_viewer: boolean;
  /** Set on a reply: the top-level comment it answers. */
  parent_id: string | null;
  /** Where the quote sat in the version it was written against. */
  anchor_start: number | null;
  anchor_end: number | null;
  ai_provenance?: EssayProvenance;
}

/** Feedback thread for an essay; callers gate essay access first. */
export async function getEssayFeedback(
  essayId: string
): Promise<EssayFeedbackRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || ctx.role === "parent_guardian") return [];
  const db = getDb();
  let essay;
  try { essay=await requireEssayReadAccess(db, ctx, essayId); } catch (error) { if (error instanceof AuthorizationError) return []; throw error; }
  const { data, error: feedbackError } = await db
    .from("essay_feedback")
    .select(
      "id, version_number, body, quoted_text, anchor_start, anchor_end, parent_feedback_id, ai_source_refs, resolved_at, created_at, users:author_user_id(first_name, last_name), author_user_id"
    )
    .eq("firm_id", ctx.firmId)
    .eq("essay_draft_id", essayId)
    .order("created_at", { ascending: true });

  if(feedbackError)throw new Error("Unable to load feedback");

  // Author staffness: batch-resolve the authors' roles for labeling.
  const authorIds = [...new Set((data ?? []).map((f) => f.author_user_id))];
  const staffAuthors = new Set<string>();
  if (authorIds.length > 0) {
    const { data: memberships } = await db
      .from("firm_memberships")
      .select("user_id, role")
      .eq("firm_id", ctx.firmId)
      .in("user_id", authorIds);
    for (const m of memberships ?? []) {
      if (isStaffRole(m.role)) staffAuthors.add(m.user_id);
    }
  }

  let feedbackRows=data??[];
  let sources:z.infer<typeof essaySourceSchema>[]=[];
  if(feedbackRows.some(f=>Array.isArray(f.ai_source_refs)&&f.ai_source_refs.length)) {
    const sourceResult=await db.rpc("essay_ai_sources",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:essay.student_id,p_family:false},READ_ONLY);
    if(sourceResult.error){logQueryErrors("getEssayFeedback",{sources:sourceResult});throw new Error("Unable to verify feedback citations");}
    sources=essaySourceSchema.array().parse(sourceResult.data);
    if(ctx.role==="student") {
      const allowed=await Promise.all(feedbackRows.map(async f=>{
        if(!Array.isArray(f.ai_source_refs)||!f.ai_source_refs.length)return true;
        const r=await db.rpc("essay_ai_sources_ready",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:essay.student_id,p_refs:f.ai_source_refs,p_family:false,p_current:false});
        if(r.error)throw new Error("Unable to verify feedback source access");return r.data===true;
      }));
      feedbackRows=feedbackRows.filter((_,i)=>allowed[i]);
    }
  }
  return feedbackRows.map((f) => {
    const user = (Array.isArray(f.users) ? f.users[0] : f.users) as {
      first_name: string;
      last_name: string;
    } | null;
    return {
      id: f.id,
      version_number: f.version_number,
      body: f.body,
      quoted_text: f.quoted_text,
      resolved_at: f.resolved_at,
      created_at: f.created_at,
      author_name: user ? `${user.first_name} ${user.last_name}` : "Unknown",
      author_is_staff: staffAuthors.has(f.author_user_id),
      author_is_viewer: f.author_user_id === ctx.dbUserId,
      parent_id: f.parent_feedback_id,
      anchor_start: f.anchor_start,
      anchor_end: f.anchor_end,
      ai_provenance:Array.isArray(f.ai_source_refs)&&f.ai_source_refs.length?reviewEssayProvenance(f.ai_source_refs,sources,[],essay.student_id,ctx.role==="student"?"student":"staff"):undefined,
    };
  });
}

export interface EssayPromptRow {
  id: string;
  title: string;
  prompt_text: string;
  word_limit: number | null;
  college_id: string | null;
  college_name: string | null;
}

export async function getEssayPrompts(): Promise<EssayPromptRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  const db = getDb();
  const { data } = await db
    .from("essay_prompts")
    .select("id, title, prompt_text, word_limit, college_id, colleges(name)")
    .eq("firm_id", ctx.firmId)
    .eq("is_active", true)
    .order("created_at", { ascending: false });
  return (data ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    prompt_text: p.prompt_text,
    word_limit: p.word_limit,
    college_id: p.college_id,
    college_name:
      ((Array.isArray(p.colleges) ? p.colleges[0] : p.colleges) as {
        name: string;
      } | null)?.name ?? null,
  }));
}

// Task detail: shared identity, independent resource access, and no private step notes.
export async function getTaskDetail(taskId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;
  const db = getDb();
  let authorized;
  try { authorized = await requireTaskReadAccess(db, ctx, taskId); }
  catch (error) { if (error instanceof AuthorizationError) return null; throw error; }
  const { task, relationship } = authorized;
  const joined = <T,>(value: T | T[] | null) => Array.isArray(value) ? value[0] : value;
  const owner = joined(task.assignee);
  const reviewer = joined(task.reviewer);
  const student = joined(task.students);
  const kind = TASK_RESOURCE_KINDS.includes(task.related_entity_type) ? task.related_entity_type as TaskResourceKind : task.application_id ? "application" : null;
  const resourceId = kind === "application" ? task.related_entity_id || task.application_id : task.related_entity_id;
  let resource: TaskResourceLink | null = null;
  if (kind && resourceId) {
    try { resource = await requireTaskResourceAccess(db, ctx, task.student_id, kind, resourceId); }
    catch (error) { if (!(error instanceof AuthorizationError)) throw error; }
  }
  if (resource?.kind === "essay" && task.essay_feedback_id) resource = { ...resource, href: `${resource.href}#feedback-${task.essay_feedback_id}`, action: "Open essay and source feedback" };
  if(resource?.kind === "application" && task.follow_through_item_id) {
    const {followThroughPath}=await import("../applications/follow-through");
    resource={...resource,href:`${followThroughPath(resource.id,taskSurface(ctx.role))}#tracking-${task.follow_through_item_id}`,action:"Open application follow-through"};
  }
  if(resource?.kind === "application" && task.application_next_step_id) {
    const {decisionWorkspacePath}=await import("../applications/decisions");
    resource={...resource,href:`${decisionWorkspacePath(resource.id,taskSurface(ctx.role))}#next-step-${task.application_next_step_id}`,action:"Open decision and enrollment workspace"};
  }
  let application: TaskResourceLink | null = resource?.kind === "application" ? resource : null;
  const applicationId = task.application_id || resource?.applicationId;
  if (!application && applicationId) {
    try { application = await requireTaskResourceAccess(db, ctx, task.student_id, "application", applicationId); }
    catch (error) { if (!(error instanceof AuthorizationError)) throw error; }
  }
  const { data: step, error: stepError } = await db.from("student_workflow_steps")
    .select("id, student_workflow_id, student_workflows!inner(firm_id, name)")
    .eq("linked_task_id", task.id).eq("student_workflows.firm_id", ctx.firmId).maybeSingle();
  if (stepError) throw new Error("Unable to load workflow context");
  let request: DocumentRequestRow | null = null;
  if (resource?.kind === "document_request") {
    const { data, error } = await db.from("document_requests").select(DOCUMENT_REQUEST_SELECT)
      .eq("firm_id", ctx.firmId).eq("id", resource.id).maybeSingle();
    if (error) throw new Error("Unable to load document request");
    request = data ? mapDocumentRequestRows([data])[0] : null;
    // A family-level request retains the task's specific student on upload.
    if (request) request.student_id = task.student_id;
  }
  let submittedEssay: { version_number: number; body: string | null } | null = null;
  let submittedDocument: TaskResourceLink | null = null;
  if (resource?.kind === "essay" && task.submitted_version_id && ctx.role !== "parent_guardian") {
    const { data, error } = await db.from("essay_draft_versions").select("version_number, body, essay_drafts!essay_draft_versions_essay_draft_id_fkey!inner(firm_id)")
      .eq("id", task.submitted_version_id).eq("essay_draft_id", resource.id).eq("essay_drafts.firm_id", ctx.firmId).maybeSingle();
    if (error) throw new Error("Unable to load submitted version");
    submittedEssay = data ? {version_number:data.version_number,body:data.body} : null;
  }
  if (task.submitted_document_id) {
    try { submittedDocument = await requireTaskResourceAccess(db, ctx, task.student_id, "document", task.submitted_document_id); }
    catch (error) { if (!(error instanceof AuthorizationError)) throw error; }
  }
  const nextActions=task.status==="completed" ? await getTaskNextActions(db,ctx,taskId) : [];
  return { task, resource, request, application, submittedEssay, submittedDocument, nextActions, canRetry: await canRecoverTaskWorkflow(db, ctx, taskId), canReview: isStaffRole(ctx.role) && task.reviewer_user_id === ctx.dbUserId, hasLinkedWork: !!resourceId,
    surface: taskSurface(ctx.role), isStaff: isStaffRole(ctx.role),
    isMine: task.assigned_user_id === ctx.dbUserId,
    canComplete: !task.owner_pending && canSimplyComplete(task) && taskMutationAllowed({ role: ctx.role, relationship,
      visibilityScope: task.visibility_scope, isAssignee: task.assigned_user_id === ctx.dbUserId,
      isCreator: task.created_by_user_id === ctx.dbUserId }) && taskTransitionAllowed(task.status, "completed", !isStaffRole(ctx.role), task.task_type),
    reviewerName: reviewer ? `${reviewer.first_name} ${reviewer.last_name}` : "Reviewer not assigned",
    ownerName: owner ? `${owner.first_name} ${owner.last_name}` : `Awaiting ${task.owner_role || "owner"}`,
    studentName: student ? `${student.first_name} ${student.last_name}` : null,
    workflowName: step ? joined(step.student_workflows)?.name : null,
  };
}

/** Staff resource picker is limited to the current task's authorized student. */
export async function getTaskResourceChoices(taskId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];
  const db = getDb();
  const { task } = await requireTaskReadAccess(db, ctx, taskId);
  if (!task.student_id) return [];
  const groups = await Promise.all(TASK_RESOURCE_KINDS.map(async kind => {
    const table = { essay: "essay_drafts", document: "documents", document_request: "document_requests", application: "applications" }[kind];
    const { data, error } = await db.from(table).select("id").eq("firm_id", ctx.firmId).eq("student_id", task.student_id);
    if (error) throw new Error("Unable to load available work");
    const result: TaskResourceLink[] = [];
    for (const row of data ?? []) {
      try { result.push(await requireTaskResourceAccess(db, ctx, task.student_id, kind, row.id)); }
      catch (error) { if (!(error instanceof AuthorizationError)) throw error; }
    }
    return result;
  }));
  return groups.flat();
}

export async function getTaskHelpDraft(taskId?: string) {
  if (!taskId) return "";
  const detail = await getTaskDetail(taskId);
  return detail ? `I have a question about "${detail.task.title}".\nTask: ${taskPath(detail.task.id)}\n\n` : "";
}

/** The student a referenced task belongs to, to start "who is this about?" on them. */
export async function getTaskHelpStudent(taskId?: string): Promise<string | null> {
  if (!taskId) return null;
  return (await getTaskDetail(taskId))?.task.student_id ?? null;
}

/** Assigned reviewers see only currently accessible submitted tasks. */
export async function getTasksNeedingReview() {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return [];
  const db = getDb();
  const { data, error } = await db.from("tasks").select("id")
    .eq("firm_id", ctx.firmId)
    .or(`and(status.eq.submitted,reviewer_user_id.eq.${ctx.dbUserId}),needs_attention.eq.true`).eq("owner_pending", false).is("archived_at", null);
  if (error) throw new Error("Unable to load review queue", { cause: error });
  const tasks = [];
  for (const row of data ?? []) {
    try { const { task } = await requireTaskReadAccess(db, ctx, row.id); tasks.push(task); }
    catch (error) { if (!(error instanceof AuthorizationError)) throw error; }
  }
  return tasks;
}

/** Students currently running this template, limited to the caller's caseload. */
export async function getActivePlanStudents(templateId:string) {
  const ctx=await resolveUserAndFirm();if(!ctx)return [];
  requireStaff(ctx);
  const ids=await getAssignedStudentIds(ctx);const db=getDb();
  let query=db.from("student_workflows").select("id,name,status,student_id,students!inner(first_name,last_name)")
    .eq("firm_id",ctx.firmId).eq("workflow_template_id",templateId).in("status",["not_started","in_progress"]);
  if(ids!==null){if(!ids.length)return [];query=query.in("student_id",ids);}
  const {data,error}=await query.order("created_at");if(error)throw new Error("Unable to load active plans");
  return (data ?? []).map(w=>{const s=Array.isArray(w.students)?w.students[0]:w.students;return {id:w.id,studentId:w.student_id,name:`${s.first_name} ${s.last_name}`,plan:w.name,status:w.status};});
}

export async function preparePlan(db: SupabaseClient,ctx: ActorContext,input: PlanInput): Promise<PlanPreview> {
  requireStaff(ctx);
  await requireStudentAccess(db,ctx,input.studentId);
  const [tr, sr, ar, fr, existing, owners] = await Promise.all([
    db.from("workflow_templates").select("id, name, description, is_active, updated_at, instantiation_scope, workflow_template_steps(*)").eq("id",input.templateId).or(`firm_id.eq.${ctx.firmId},is_system_template.eq.true`).single(),
    db.from("students").select("graduation_year, first_name, last_name, updated_at").eq("firm_id",ctx.firmId).eq("id",input.studentId).single(),
    db.from("applications").select("id, college_id, application_type, deadline_at, deadline_source, updated_at").eq("firm_id",ctx.firmId).eq("student_id",input.studentId).order("deadline_at",{ascending:true,nullsFirst:false}),
    db.from("firms").select("timezone").eq("id",ctx.firmId).single(),
    db.from("student_workflows").select("id, student_college_id").eq("firm_id",ctx.firmId).eq("student_id",input.studentId).eq("workflow_template_id",input.templateId).not("status","eq","cancelled").or(input.studentCollegeId ? `student_college_id.eq.${input.studentCollegeId}` : "student_college_id.is.null").order("created_at").limit(1),
    taskOwnerChoices(db,ctx,input.studentId),
  ]);
  for (const result of [tr,sr,ar,fr,existing]) if(result.error) throw new Error("Unable to prepare plan");
  if(!tr.data||!sr.data) throw new Error("Plan or student not found");
  if(tr.data.is_active === false || !tr.data.workflow_template_steps?.length) throw new Error("Choose an active plan with steps");
  let apps = ar.data ?? []; let collegeName = "";
  if(tr.data.instantiation_scope === "student_college") {
    if(!input.studentCollegeId) throw new Error("Choose a college from the student's list");
    const {data:college,error} = await db.from("student_colleges").select("college_id, colleges(name)").eq("id",input.studentCollegeId).eq("firm_id",ctx.firmId).eq("student_id",input.studentId).single();
    if(error||!college) throw new Error("College not accessible");
    const c = Array.isArray(college.colleges) ? college.colleges[0] : college.colleges;
    collegeName=c?.name ?? "College";
    apps=apps.filter(a=>a.college_id===college.college_id);
    if(apps.length>1) throw new Error("Multiple applications exist for this college. Resolve the application before assigning its plan.");
  } else if(input.studentCollegeId) throw new Error("This plan applies to the whole student, not a college");
  const timezone=fr.data?.timezone || "America/New_York"; const today=firmTodayIso(Date.now(),timezone);
  const baseApplication=apps.find(a=>a.deadline_at);
  const startDate=input.startDate ? dateOnly.parse(input.startDate) : collegeName && baseApplication ? offsetDate(baseApplication.deadline_at!.slice(0,10),-45) : today;
  const templateSteps = [...(tr.data.workflow_template_steps ?? [])].sort((a,b)=>a.step_order-b.step_order);
  if (Object.keys(input.edits ?? {}).some(id => !templateSteps.some(s => s.id === id))) throw new Error("Template changed. Preview again");
  const steps: PreviewStep[]=[];
  for(const step of templateSteps) {
    const edit=planEditSchema.parse(input.edits?.[step.id] ?? {});
    const owner=Object.hasOwn(edit,"owner") && edit.owner === null ? {userId:null,role:step.default_assignee_role || "counselor",ready:false} : resolveOwnerFromChoices(owners,step.default_assignee_role,edit.owner);
    let app = collegeName ? baseApplication : step.deadline_anchor ? apps.find(a=>a.deadline_at && (step.deadline_anchor==='earliest_rd_deadline' ? a.application_type==='rd' : ['ea','ed','ed2','rea'].includes(a.application_type))) : undefined;
    if(!step.deadline_anchor && (input.startDate || !collegeName || step.default_due_offset_days == null)) app=undefined;
    let due: string | null = null; let dueSource: PlanSnapshot['dueSource']='start'; let deadlineOffset: number | null=null;
    if(app?.deadline_at) {
      deadlineOffset=step.deadline_anchor ? 0 : (step.default_due_offset_days ?? 0)-45;
      due=offsetDate(app.deadline_at.slice(0,10),deadlineOffset); dueSource='application';
    } else if(step.deadline_anchor && sr.data.graduation_year) {
      due=step.deadline_anchor==='earliest_rd_deadline' ? `${sr.data.graduation_year}-01-01` : `${sr.data.graduation_year-1}-11-01`; dueSource='estimate';
    } else if(step.default_due_offset_days != null) due=offsetDate(startDate,step.default_due_offset_days);
    if(Object.hasOwn(edit,'due')) {due=edit.due ?? null;dueSource='manual';}
    steps.push({template_step_id:step.id,assigned_user_id:owner.ready?owner.userId:null,due_date:due,
      snapshot_json:{title:edit.title ?? step.name,description:edit.description === undefined ? step.description : edit.description,
        priority:edit.priority ?? 'medium',visibility:step.visibility_scope,owner:owner.userId,ownerRole:owner.role,ownerReady:owner.ready,
        completionMode:step.completion_mode ?? 'simple',taskType:step.task_type ?? 'workflow_step',dependency:step.depends_on_step_id,
        dueSource,applicationId:app?.id ?? null,deadlineOffset,estimate:dueSource!=='manual' && (dueSource==='estimate' || (!!collegeName && !app) || (!!app && app.deadline_source!=='explicit')),timezone}});
  }
  const sourceChecks={student:{id:input.studentId,updated_at:sr.data.updated_at},template:{id:tr.data.id,updated_at:tr.data.updated_at},steps:templateSteps.map(s=>({id:s.id,updated_at:s.updated_at})),applications:apps.map(a=>({id:a.id,updated_at:a.updated_at}))};
  const existingId=existing.data?.find(w=>(w.student_college_id ?? null)===(input.studentCollegeId ?? null))?.id ?? null;
  const fingerprint=createHash('sha256').update(JSON.stringify({sourceChecks,owners:[...owners].sort((a,b)=>a.id.localeCompare(b.id)),timezone,startDate,studentId:input.studentId,college:input.studentCollegeId,})).digest('hex');
  return {fingerprint,studentName:`${sr.data.first_name ?? ""} ${sr.data.last_name ?? ""}`.trim(),description:tr.data.description ?? null,name:input.name || `${tr.data.name}${collegeName ? ` — ${collegeName}` : ''}`,startDate,timezone,today,existingId,steps,owners,sourceChecks};
}

/** Visible, direct successors for a completed task, without hidden prerequisite text. */
export async function getTaskNextActions(db:SupabaseClient,ctx:ActorContext,taskId:string) {
  const {task}=await requireTaskReadAccess(db,ctx,taskId);
  if(task.status!=='completed' || !task.student_id)return [];
  const {data:step,error}=await db.from('student_workflow_steps')
    .select('template_step_id,student_workflow_id,student_workflows!inner(firm_id)')
    .eq('linked_task_id',taskId).eq('student_workflows.firm_id',ctx.firmId).maybeSingle();
  if(error)throw new Error('Unable to load next action');if(!step)return [];
  const {data:workflow,error:workflowError}=await db.from('student_workflows').select(WORKFLOW_SELECT)
    .eq('id',step.student_workflow_id).eq('firm_id',ctx.firmId).eq('student_id',task.student_id).single();
  if(workflowError)throw new Error('Unable to load next action');
  const scopes=isStaffRole(ctx.role)?['staff','student','family']:ctx.role==='student'?['student','family']:['family'];
  const shaped=shapeWorkflowRow(workflow as unknown as RawWorkflowRow,scopes,ctx.dbUserId);
  return shaped.visible_steps.filter(s=>s.depends_on_step_id===step.template_step_id && !['completed','skipped'].includes(s.status))
    .map(s=>({title:s.title,owner:s.assignee_name || 'your counseling team',href:s.task_id?taskPath(s.task_id):null}));
}


export interface CollegePromptSetRow {
  id: string;
  scorecard_id: number;
  college_name: string;
  entry_year: number;
  coverage: "verified" | "no_supplement" | "needs_review";
  source_url: string;
  verified_on: string | null;
  notes: string;
  firm_id?: string | null;
  review_state?: "draft" | "published" | "archived";
  revision?: number;
  review_due_on?: string | null;
  college_library_prompts: {
    id: string; prompt_key?: string; title: string; prompt_text: string;
    word_limit: number | null; character_limit: number | null;
    requirement: "required" | "optional" | "conditional";
    text_kind: "summary" | "verbatim"; sort_order: number;
  }[];
}

export interface CollegePromptReviewRow extends CollegePromptSetRow {
  firm_id: string | null;
  review_state: "draft" | "published" | "archived";
  revision: number;
  review_due_on: string | null;
  updated_at: string;
  review_notes: string;
  published_at: string | null;
}

const PROMPT_PUBLIC_COLUMNS = "id, firm_id, scorecard_id, college_name, entry_year, coverage, source_url, verified_on, notes, review_state, revision, review_due_on, college_library_prompts(id, prompt_key, title, prompt_text, word_limit, character_limit, requirement, text_kind, sort_order)";

/** Private review evidence is fetched only for staff in their own firm. */
export async function getCollegePromptReviews(): Promise<CollegePromptReviewRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  requireStaff(ctx);
  const db = getDb();
  const [sets, evidence] = await Promise.all([
    db.from("college_prompt_sets").select(`${PROMPT_PUBLIC_COLUMNS}, updated_at, published_at`)
      .eq("firm_id", ctx.firmId).order("updated_at", { ascending: false }),
    db.from("college_prompt_review_evidence").select("prompt_set_id, review_notes").eq("firm_id", ctx.firmId),
  ]);
  if (sets.error || evidence.error) throw new Error("Unable to load prompt reviews");
  const notes = new Map((evidence.data ?? []).map(row => [row.prompt_set_id, row.review_notes]));
  return (sets.data ?? []).map(row => ({ ...row, review_notes: notes.get(row.id) ?? "" })) as CollegePromptReviewRow[];
}

/** Effective published requirements only; no private review evidence. */
export async function getCollegePromptLibrary(): Promise<CollegePromptSetRow[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return [];
  requireStaff(ctx);
  const { data, error } = await getDb().from("college_prompt_sets")
    .select(PROMPT_PUBLIC_COLUMNS)
    .or(`firm_id.is.null,firm_id.eq.${ctx.firmId}`).eq("review_state", "published")
    .order("college_name").order("entry_year", { ascending: false });
  if (error) throw new Error("Unable to load the college prompt library");
  return effectivePromptSets((data ?? []) as CollegePromptSetRow[]);
}

/** One authorized public projection for all college workspaces. Private staff
 * fields and essay bodies never enter this payload, including with local RLS off. */
export async function getCollegeWorkspace(id: string): Promise<CollegeWorkspaceData | null> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;
  const db = getDb();
  const hiddenCoachTasks=await hiddenCoachingTaskIds(db,ctx);

  let access;
  try {
    access = await requireCollegeWorkspaceAccess(db, ctx, id);
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
  const surface = taskSurface(ctx.role);
  const scopes = surface === "student" ? ["student", "family", "firm"] : ["family", "firm"];
  let essayQuery = db.from("essay_drafts")
    .select("id, title, status, visibility_scope, library_prompt_id, library_prompt_slot, current_version_number, updated_at")
    .eq("firm_id", ctx.firmId).eq("student_id", access.student_id).eq("student_college_id", id)
    .order("updated_at", { ascending: false });
  if (surface !== "staff") essayQuery = essayQuery.in("visibility_scope", scopes);
  const [student, college, list, application, essays, workflows] = await Promise.all([
    db.from("students").select("id, first_name, last_name, graduation_year")
      .eq("firm_id", ctx.firmId).eq("id", access.student_id).single(),
    db.from("colleges").select("id, name, website_url, city, state_region, scorecard_id")
      .eq("id", access.college_id).single(),
    db.from("student_colleges").select("id, category, round_type, intended_major, status, interview_status, interview_at, engagement_log_json")
      .eq("firm_id", ctx.firmId).eq("id", id).single(),
    db.from("applications").select("id, stage, application_type, deadline_at, deadline_source, submitted_at, decision_result, checklist_json")
      .eq("firm_id", ctx.firmId).eq("student_id", access.student_id).eq("student_college_id", id).maybeSingle(),
    essayQuery,
    db.from("student_workflows").select("id, student_workflow_steps(id)")
      .eq("firm_id", ctx.firmId).eq("student_id", access.student_id).eq("student_college_id", id),
  ]);
  for (const result of [student, college, list, application, essays, workflows]) {
    if (result.error) throw new Error("Unable to load college workspace");
  }
  if (!student.data || !college.data || !list.data) return null;
  const unit = college.data.scorecard_id;
  const [promptResult, byUnit, announcements] = await Promise.all([
    unit == null ? { data: null, error: null } : db.from("college_prompt_sets")
      .select(PROMPT_PUBLIC_COLUMNS)
      .or(`firm_id.is.null,firm_id.eq.${ctx.firmId}`).eq("review_state", "published")
      .eq("scorecard_id", unit).eq("entry_year", student.data.graduation_year),
    campuses.has(unit) || eligibleCampuses.has(unit)
      ? universityFacts(ctx.firmId, ctx.dbUserId) : publishedFacts([]),
    universityRankingLinks(db, ctx, [unit]),
  ]);
  if (promptResult.error) throw new Error("Unable to load college requirements");

  const essayIds = (essays.data ?? []).map(e => e.id);
  const stepIds = (workflows.data ?? []).flatMap(w => w.student_workflow_steps.map(s => s.id));
  const clauses: string[] = [];
  if (application.data) {
    clauses.push(`application_id.eq.${application.data.id}`,
      `and(related_entity_type.eq.application,related_entity_id.eq.${application.data.id})`);
  }
  if (essayIds.length) clauses.push(`and(related_entity_type.eq.essay,related_entity_id.in.(${essayIds.join(",")}))`);
  if (stepIds.length) clauses.push(`workflow_step_id.in.(${stepIds.join(",")})`);
  let tasks: CollegeWorkspaceData["tasks"] = [];
  if (clauses.length) {
    let query = coachingTaskScope(db.from("tasks").select("id, title, status, owner_role, due_at, due_on"),hiddenCoachTasks)
      .eq("firm_id", ctx.firmId).eq("student_id", access.student_id).is("archived_at", null)
      .or(clauses.join(",")).order("due_at", { ascending: true, nullsFirst: false });
    if (surface !== "staff") query = query.in("visibility_scope", scopes).eq("owner_pending", false);
    const result = await query;
    if (result.error) throw new Error("Unable to load college tasks");
    tasks = result.data ?? [];
  }
  return {
    surface, canManage: surface === "staff" && ctx.role !== "read_only_staff",
    canReviewPrompts: canMaintainCollegePrompts(ctx.role),
    student: student.data, college: college.data, list: list.data, officialFacts: byUnit.get(unit),
    rankingLinks: announcements.get(unit),
    application: application.data, promptSet: effectivePromptSets((promptResult.data ?? []) as CollegePromptSetRow[])[0] ?? null,
    essays: essays.data ?? [], tasks,
  };
}

/** Parent read-only essay view. An explicit family/firm audience is required;
 * neither private student drafts nor private counselor feedback are fetched. */
export async function getParentEssayById(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const resolved = await resolveParentForPortal();
  if (!resolved || !resolved.studentIds.length) return null;
  const { ctx, db, studentIds } = resolved;
  const { data, error } = await db.from("essay_drafts")
    .select("id, title, status, prompt_text, body, word_count_target, word_count_limit, character_count_limit, library_prompt_snapshot, student_college_id, student_id, updated_at")
    .eq("firm_id", ctx.firmId).eq("id", id).in("student_id", studentIds)
    .in("visibility_scope", ["family", "firm"]).maybeSingle();
  if (error) throw new Error("Unable to load shared essay");
  return data;
}

/** Names only, for interview navigation. Parent interviews never share a response row. */
export async function getInterviewStudents() {
  const ctx=await resolveUserAndFirm(); if(!ctx) return [];
  const db=getDb();
  let query=db.from("students").select("id,first_name,last_name,school_name,graduation_year").eq("firm_id",ctx.firmId);
  if(ctx.role==="student") query=query.eq("user_id",ctx.dbUserId);
  else if(ctx.role==="parent_guardian") {
    const members=await db.from("family_members").select("family_id").eq("firm_id",ctx.firmId).eq("user_id",ctx.dbUserId);
    if(members.error) throw new Error("Unable to load interview students");
    const families=(members.data??[]).map(m=>m.family_id); if(!families.length)return [];
    query=query.in("family_id",families);
  } else {
    const ids=await getAssignedStudentIds(ctx); if(ids!==null){if(!ids.length)return [];query=query.in("id",ids);}
  }
  const result=await query.order("last_name");
  if(result.error)throw new Error("Unable to load interview students");
  return result.data??[];
}

/** One student on the parent's interview page, with how far this parent has got. */
export interface ParentInterviewSummary {
  id: string;
  first_name: string;
  last_name: string;
  school_name: string | null;
  graduation_year: number | null;
  done: number;
  total: number;
}

/**
 * Parent portal: the household's students with the caller's own interview
 * progress. Reads only answers the caller wrote as a parent, so another
 * parent's progress never shows.
 */
export async function getParentInterviewSummaries(): Promise<ParentInterviewSummary[]> {
  const ctx = await resolveUserAndFirm();
  if (!ctx || ctx.role !== "parent_guardian") return [];
  const students = await getInterviewStudents();
  if (!students.length) return [];
  const { data, error } = await getDb()
    .from("student_interview_answers")
    .select("id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,discussion_requested,answer,state,audience,revision,updated_at")
    .eq("firm_id", ctx.firmId)
    .eq("respondent_user_id", ctx.dbUserId)
    .eq("respondent_kind", "parent")
    .in("student_id", students.map((student) => student.id));
  if (error) throw new Error("Unable to load interview progress");
  const answers = (data ?? []) as InterviewAnswer[];
  return students.map((student) => {
    const { done, total } = interviewProgress("parent", answers.filter((a) => a.student_id === student.id));
    return { ...student, done, total };
  });
}

export async function getInterviewWorkspace(studentId:string):Promise<InterviewWorkspace|null> {
 const ctx=await resolveUserAndFirm(); if(!ctx)return null;
 const db=getDb();
 try {await requireInterviewAccess(db,ctx,studentId);} catch(error){if(error instanceof AuthorizationError)return null;throw error;}
 const {data:student,error}=await db.from("students").select("id,first_name,last_name,school_name,graduation_year,user_id,family_id").eq("firm_id",ctx.firmId).eq("id",studentId).maybeSingle();
 if(error)throw new Error("Unable to load interview"); if(!student)return null;
 const kind=ctx.role==="student"?"student":ctx.role==="parent_guardian"?"parent":"staff";
 let answers=db.from("student_interview_answers").select("id,student_id,respondent_user_id,respondent_kind,question_key,template_version,structured_response,discussion_requested,answer,state,audience,revision,updated_at").eq("firm_id",ctx.firmId).eq("student_id",studentId);
 let entries=db.from("student_story_bank").select("id,student_id,kind,title,body,reflection,tags,audience,review_state,created_by_user_id,source_answer_id,story_ids,revision,updated_at").eq("firm_id",ctx.firmId).eq("student_id",studentId);
 let followups=db.from("student_interview_followups").select("id,student_id,recipient_user_id,question,reply,status,audience,source_answer_id,discussion_request,revision,updated_at").eq("firm_id",ctx.firmId).eq("student_id",studentId);
 let checkpoints=db.from("student_interview_checkpoints").select("respondent_user_id,stage,reviewed_at").eq("firm_id",ctx.firmId).eq("student_id",studentId);
 let essays=db.from("essay_drafts").select("id,title,visibility_scope").eq("firm_id",ctx.firmId).eq("student_id",studentId);
 let strategy=db.from("student_strategy_sections").select("id,student_id,section_key,body,evidence,publication_state,student_review,student_note,family_shared,revision,updated_at,reviewed_at").eq("firm_id",ctx.firmId).eq("student_id",studentId);
 if(kind!=="staff")strategy=strategy.eq("publication_state","shared").neq("section_key","counselor_notes");
 if(kind==="parent")strategy=strategy.eq("family_shared",true).eq("student_review","accurate");
 if(kind!=="staff") {
   answers=answers.or(`respondent_user_id.eq.${ctx.dbUserId},audience.eq.family`);
   followups=followups.or(`recipient_user_id.eq.${ctx.dbUserId},audience.eq.family`);
   checkpoints=checkpoints.eq("respondent_user_id",ctx.dbUserId);
   essays=essays.in("visibility_scope",kind==="student"?["student","family","firm"]:["family","firm"]);
 }
 if(kind==="parent") entries=entries.eq("audience","family").eq("review_state","confirmed");
 const results=await Promise.all([
   answers.order("question_key"),entries.order("updated_at",{ascending:false}),
   followups.order("updated_at",{ascending:false}),checkpoints,essays.order("title"),
   db.from("student_story_essay_links").select("entry_id,essay_id").eq("firm_id",ctx.firmId).eq("student_id",studentId),
   student.family_id?db.from("family_members").select("user_id").eq("firm_id",ctx.firmId).eq("family_id",student.family_id):Promise.resolve({data:[],error:null}),
   kind!=="parent"?db.from("student_story_sources").select("entry_id,original_text").eq("firm_id",ctx.firmId).eq("student_id",studentId):Promise.resolve({data:[],error:null}),
   strategy,
   readCollegeCatalog((from, to, options) =>
     db.from("colleges").select("id,name,state_region", options).order("name").order("id").range(from, to)
   ).then(data => ({data, error: null})),
 ]);
 if(results.some(r=>r.error))throw new Error("Unable to load interview responses or stories");
 const sources=new Map((results[7].data??[]).map(s=>[s.entry_id,s.original_text]));
 const entryRows=(results[1].data??[]).map(e=>({...e,source_excerpt:sources.get(e.id)??null})) as unknown as BankEntry[];
 const visibleEntries=kind==="parent"?familyVisibleEntries(entryRows):entryRows;
 const essayRows=(results[4].data??[]).map(e=>({id:e.id,title:e.title??"Untitled essay",visibility_scope:e.visibility_scope}));
 const entryIds=new Set(visibleEntries.map(e=>e.id)),essayIds=new Set(essayRows.map(e=>e.id));
 const userIds=[student.user_id,...(results[6].data??[]).map(m=>m.user_id)].filter((x):x is string=>!!x);
 const [names,memberships]=await Promise.all([
  userIds.length?db.from("users").select("id,first_name,last_name").in("id",userIds):Promise.resolve({data:[],error:null}),
  userIds.length?db.from("firm_memberships").select("user_id,role").eq("firm_id",ctx.firmId).eq("status","active").in("user_id",userIds):Promise.resolve({data:[],error:null}),
 ]);
 if(names.error||memberships.error)throw new Error("Unable to load interview participants");
 const respondents=new Set((memberships.data??[]).filter(m=>m.role==="student"||m.role==="parent_guardian").map(m=>m.user_id));
 return {
  student:{id:student.id,name:`${student.first_name} ${student.last_name}`,school:student.school_name,graduationYear:student.graduation_year},
  actorId:ctx.dbUserId,role:ctx.role,canCounsel:canCounselInterview(ctx.role),kind,
  answers:(results[0].data??[]) as InterviewAnswer[],entries:visibleEntries,
  strategySections:visibleStrategySections((results[8].data??[]) as unknown as StrategySection[],{answers:(results[0].data??[]) as InterviewAnswer[],entries:visibleEntries},kind),
  followups:(results[2].data??[]) as InterviewFollowup[],checkpoints:results[3].data??[],
  respondents:(names.data??[]).filter(u=>respondents.has(u.id)).map(u=>({id:u.id,name:`${u.first_name} ${u.last_name}`,kind:u.id===student.user_id?"student" as const:"parent" as const})),
  essays:essayRows,links:(results[5].data??[]).filter(l=>entryIds.has(l.entry_id)&&essayIds.has(l.essay_id)),
  // The global college catalog, for the stage 1 college pickers.
  collegeOptions:((results[9].data??[]) as {id:string;name:string;state_region:string|null}[]).map(c=>({id:c.id,name:c.name,state:c.state_region})),
 };
}

/** Reusable AI context is recipient-scoped in the database as well as in the
 * action layer. It never loads private notes or raw interview snapshots. */
export async function getStudentAiWorkspace(studentId: string, recipientId: string) {
 const ctx = await resolveUserAndFirm();
 if (!ctx) throw new AuthorizationError("Please sign in");
 const db = getDb();
 await requireStudentAiAccess(db, ctx, studentId, recipientId);
 const result = await db.rpc("student_ai_context", { p_firm: ctx.firmId, p_actor: ctx.dbUserId, p_student: studentId, p_recipient: recipientId });
 if (result.error || !result.data) throw new Error("Unable to load AI context");
 const context = result.data as StudentAiContext;
 const requests = await db.from("student_ai_requests").select("id,mode,source_refs,result,used_indices,created_at")
  .eq("firm_id",ctx.firmId).eq("student_id",studentId).eq("owner_user_id",ctx.dbUserId).eq("recipient_user_id",recipientId).eq("status","ready")
  .gte("created_at",new Date(Date.now()-30*86400000).toISOString()).order("created_at",{ascending:false}).limit(12);
 if (requests.error) throw new Error("Unable to load AI suggestions");
 // Repeat source freshness checks for the local service-role fallback.
 const visible = (requests.data ?? []).flatMap(row => {
  try {
   const sources = selectStudentContext(context,row.mode,row.source_refs);
   const result = readAssistanceResult(row.result,row.mode,sources,questionsFor(context.recipientKind).filter(q=>!context.excludedQuestionKeys.includes(q.key)).map(q=>q.key));
   return [{...row,result} as AssistanceRequest];
  } catch { return []; }
 });
 return { context, requests: visible };
}

/** The planning board returns only persona-visible essays, material and notes.
 * Gap/reuse calculations happen after these filters; no hidden-work counts or
 * original interview snapshots are included, even with local RLS disabled. */
/** Off-limits essay topics (student J5, parent R14). Callers authorize access
 * to the student first. Staff see both voices; a student or parent gets only
 * their own answer here, whatever its sharing setting. */
async function loadEssayBoundaries(db: SupabaseClient, ctx: ActorContext, studentId: string): Promise<EssayBoundary[]> {
 let query = db.from("student_interview_answers").select("respondent_user_id,respondent_kind,question_key,template_version,structured_response,state")
  .eq("firm_id",ctx.firmId).eq("student_id",studentId).in("question_key",BOUNDARY_QUESTION_KEYS).eq("state","answered");
 if (!isStaffRole(ctx.role)) query = query.eq("respondent_user_id",ctx.dbUserId);
 const { data, error } = await query.order("respondent_kind",{ascending:false});
 if (error) throw new Error("Unable to load essay boundaries");
 return essayBoundaries(data ?? [], ctx.dbUserId);
}

export async function getEssayPlanningBoard(studentId: string, editingEssayId?: string): Promise<EssayPlanningBoardData | null> {
 const ctx = await resolveUserAndFirm(); if (!ctx || !z.uuid().safeParse(studentId).success) return null;
 const db = getDb();
 try { await requireInterviewAccess(db, ctx, studentId); } catch (error) { if (error instanceof AuthorizationError) return null; throw error; }
 const surface = taskSurface(ctx.role);
 let essaysQuery = db.from("essay_drafts").select("id,title,essay_type,prompt_text,body,status,visibility_scope,student_college_id,application_id,library_prompt_id,library_prompt_slot,library_prompt_snapshot,word_count_target,word_count_limit,character_count_limit,current_version_number")
  .eq("firm_id",ctx.firmId).eq("student_id",studentId).order("updated_at",{ascending:false});
 essaysQuery = editingEssayId && z.uuid().safeParse(editingEssayId).success ? essaysQuery.or(`application_phase.eq.application,id.eq.${editingEssayId}`) : essaysQuery.eq("application_phase","application");
 let entriesQuery = db.from("student_story_bank").select("id,kind,title,body,reflection,tags,audience,review_state,story_ids,revision")
  .eq("firm_id",ctx.firmId).eq("student_id",studentId).order("title");
 if (surface !== "staff") essaysQuery = essaysQuery.in("visibility_scope",surface === "student" ? ["student","family","firm"] : ["family","firm"]);
 if (surface === "family") entriesQuery = entriesQuery.eq("audience","family").eq("review_state","confirmed");
 const [student,lists,apps,essays,entries,boundaries] = await Promise.all([
  db.from("students").select("id,first_name,last_name,graduation_year").eq("firm_id",ctx.firmId).eq("id",studentId).maybeSingle(),
  db.from("student_colleges").select("id,college_id,round_type,colleges(name,scorecard_id)").eq("firm_id",ctx.firmId).eq("student_id",studentId),
  db.from("applications").select("id,student_college_id,deadline_at,application_type,stage").eq("firm_id",ctx.firmId).eq("student_id",studentId),
  essaysQuery,entriesQuery,loadEssayBoundaries(db,ctx,studentId),
 ]);
 if ([student,lists,apps,essays,entries].some(r=>r.error)) throw new Error("Unable to load the essay planning board");
 if (!student.data) return null;
 const listRows = (lists.data ?? []).map(row=>({...row,college:Array.isArray(row.colleges)?row.colleges[0]:row.colleges}));
 const scorecards = listRows.map(row=>row.college?.scorecard_id).filter((v):v is number=>v!=null);
 const essayIds = (essays.data ?? []).map(e=>e.id);
 let plansQuery = db.from("student_essay_plans").select("essay_id,approach,angle,source_versions,ai_source_refs,review_state,family_shared,revision,updated_at").eq("firm_id",ctx.firmId).eq("student_id",studentId).in("essay_id",essayIds);
 if (surface === "family") plansQuery = plansQuery.eq("family_shared",true).eq("review_state","confirmed");
 const [sets,plans,links] = await Promise.all([
  scorecards.length ? db.from("college_prompt_sets").select(PROMPT_PUBLIC_COLUMNS).or(`firm_id.is.null,firm_id.eq.${ctx.firmId}`).eq("review_state","published").eq("entry_year",student.data.graduation_year).in("scorecard_id",scorecards) : Promise.resolve({data:[],error:null}),
  essayIds.length ? plansQuery : Promise.resolve({data:[],error:null}),
  essayIds.length ? db.from("student_story_essay_links").select("entry_id,essay_id").eq("firm_id",ctx.firmId).eq("student_id",studentId).in("essay_id",essayIds) : Promise.resolve({data:[],error:null}),
 ]);
 if ([sets,plans,links].some(r=>r.error)) throw new Error("Unable to load essay plans, sources or requirements");
 const effective = effectivePromptSets((sets.data??[]) as CollegePromptSetRow[]);
 const schools: PlanningSchoolSource[] = listRows.map(list=>{
  const app = (apps.data??[]).find(a=>a.student_college_id===list.id);
  const promptSet = effective.find(s=>s.scorecard_id===list.college?.scorecard_id)??null;
  return {id:list.id,name:list.college?.name??"College",scorecardId:list.college?.scorecard_id??null,applicationId:app?.id??null,deadline:app?.deadline_at??null,round:app?.application_type??list.round_type,
   coverage:promptSet?.coverage??null,sourceUrl:promptSet?.source_url??null,checkedOn:promptSet?.verified_on??null,notes:promptSet?.notes??"",promptSet};
 }).sort((a,b)=>a.name.localeCompare(b.name));
 const essayRows: PlanningEssay[] = (essays.data??[]).map(e=>({id:e.id,title:e.title,essay_type:e.essay_type,prompt_text:e.prompt_text,status:e.status,visibility_scope:e.visibility_scope,
  student_college_id:e.student_college_id,application_id:e.application_id,library_prompt_id:e.library_prompt_id,library_prompt_slot:e.library_prompt_slot,library_prompt_snapshot:e.library_prompt_snapshot,
  wordLimit:resolveWordLimit(e),characterLimit:e.character_count_limit,wordCount:e.body?.trim()?e.body.trim().split(/\s+/).length:0,characterCount:e.body?.length??0,current_version_number:e.current_version_number}));
 const sourceResult = await db.rpc("essay_ai_sources",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:studentId,p_family:surface==="family"},READ_ONLY);
 const familySourceResult = surface === "family" ? sourceResult : await db.rpc("essay_ai_sources",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:studentId,p_family:true},READ_ONLY);
 if(sourceResult.error || familySourceResult.error) {
  logQueryErrors("getEssayPlanningBoard",surface==="family"?{familySources:familySourceResult}:{sources:sourceResult,familySources:familySourceResult});
  throw new Error("Unable to review cited student context");
 }
 const contextSources = essaySourceSchema.array().parse(sourceResult.data), familySources = essaySourceSchema.array().parse(familySourceResult.data);
 const material = (entries.data??[]) as PlanningEntry[];
 const visibleEntries = surface === "family" ? familyVisibleEntries(material) : material;
 const visibleIds = new Set(visibleEntries.map(e=>e.id));
 const rows = await Promise.all(planningRows(schools,essayRows).map(async row=>{
  const rawIds = row.essay ? (links.data??[]).filter(l=>l.essay_id===row.essay!.id).map(l=>l.entry_id) : [];
  const rawPlan = (plans.data??[]).find(p=>p.essay_id===row.essay?.id) as EssayPlan|undefined;
  const provenance = rawPlan ? reviewEssayProvenance(rawPlan.ai_source_refs ?? [],contextSources,familySources,studentId,surface) : null;
  if(provenance && surface==="student" && !provenance.available) {
   const access=await db.rpc("essay_ai_sources_ready",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:studentId,p_refs:provenance.refs,p_family:false,p_current:false});
   if(access.error)throw new Error("Unable to check cited context access");provenance.available=access.data===true;
  }
  const plan = rawPlan && provenance && (surface === "staff" || (surface === "family" ? provenance.familyReady : provenance.available)) ? {...rawPlan,provenance} : null;
  return {...row,entryIds:rawIds.filter(id=>visibleIds.has(id)),plan:plan&&(surface!=="family"||familyPlanVisible(plan,row.essay!,rawIds,visibleEntries))?plan:null};
 }));
 return {student:{id:student.data.id,name:`${student.data.first_name} ${student.data.last_name}`,graduationYear:student.data.graduation_year},surface,
  canEdit:surface==="student"||canCounselInterview(ctx.role),canAssign:surface==="staff"&&canCounselInterview(ctx.role),
  schools:schools.map(s=>({id:s.id,name:s.name,applicationId:s.applicationId,deadline:s.deadline,round:s.round,coverage:s.coverage,sourceUrl:s.sourceUrl,checkedOn:s.checkedOn,notes:s.notes})),rows,entries:visibleEntries,boundaries};
}

/** The editor receives only its own essay's authorized planning material.
 * Family pages never fetch feedback/history or serialize hidden context IDs. */
function versionAuthor(users: unknown, isViewer: boolean) {
  const user = (Array.isArray(users) ? users[0] : users) as { first_name: string; last_name: string } | null;
  return { authorName: user ? `${user.first_name} ${user.last_name}` : "Unknown", authorIsViewer: isViewer };
}

export async function getEssayDraftingContext(essayId: string): Promise<EssayDraftingData | null> {
 const ctx = await resolveUserAndFirm(); if (!ctx) return null;
 const db = getDb();
  const hiddenCoachTasks=await hiddenCoachingTaskIds(db,ctx);
 let essay;
 try { essay = await requireEssayReadAccess(db, ctx, essayId); } catch (error) { if (error instanceof AuthorizationError) return null; throw error; }
 const board = await getEssayPlanningBoard(essay.student_id, essayId);
 const row = board?.rows.find(r => r.essay?.id === essayId); if (!board || !row) return null;
 const family = board.surface === "family";
 let outlineQuery = db.from("student_essay_outlines").select("essay_id,content,context_versions,ai_source_refs,review_state,family_shared,revision,updated_at")
  .eq("firm_id",ctx.firmId).eq("student_id",essay.student_id).eq("essay_id",essayId);
 if (family) outlineQuery = outlineQuery.eq("family_shared",true).eq("review_state","confirmed");
 const [outlineResult,contextResult,versionResult,taskResult,submissionResult] = await Promise.all([
  outlineQuery.maybeSingle(),
  db.rpc("essay_outline_context",{p_firm:ctx.firmId,p_essay:essayId}),
  family ? Promise.resolve({data:[],error:null}) : db.from("essay_draft_versions").select("id,version_number,body,commentary,created_at,created_by_user_id,users:created_by_user_id(first_name,last_name),essay_drafts!essay_draft_versions_essay_draft_id_fkey!inner(firm_id)")
   .eq("essay_draft_id",essayId).eq("essay_drafts.firm_id",ctx.firmId).order("version_number",{ascending:false}).limit(50),
  family ? Promise.resolve({data:[],error:null}) : coachingTaskScope(db.from("tasks").select("id,essay_feedback_id,title,status,owner_pending,visibility_scope"),hiddenCoachTasks)
   .eq("firm_id",ctx.firmId).eq("student_id",essay.student_id).eq("related_entity_type","essay").eq("related_entity_id",essayId).not("essay_feedback_id","is",null).is("archived_at",null),
  family ? Promise.resolve({data:[],error:null}) : db.from("essay_submission_versions").select("version_id,submitted_at").eq("firm_id",ctx.firmId).eq("student_id",essay.student_id).eq("essay_id",essayId),
 ]);
 if ([outlineResult,contextResult,versionResult,taskResult,submissionResult].some(r=>r.error)) throw new Error("Unable to load the connected writing workspace");
 const parsedContext = outlineContextSchema.safeParse(contextResult.data);
 if (!parsedContext.success) throw new Error("Unable to load planning context");
 const context = parsedContext.data, allEntries = board.entries;
 const selectedIds = new Set(row.entryIds);
 for (const entry of allEntries) if (selectedIds.has(entry.id) && entry.kind === "narrative") for (const id of entry.story_ids) selectedIds.add(id);
 const entries = allEntries.filter(e=>selectedIds.has(e.id));
 const content = outlineResult.data ? outlineContentSchema.safeParse(outlineResult.data.content) : null;
 const savedContext = outlineResult.data ? outlineContextSchema.safeParse(outlineResult.data.context_versions) : null;
 const candidate = outlineResult.data && content?.success && savedContext?.success ? {...outlineResult.data,content:content.data,context_versions:savedContext.data} as EssayOutline : null;
 const sourceResult = await db.rpc("essay_ai_sources",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:essay.student_id,p_family:family},READ_ONLY);
 const familySourceResult = family ? sourceResult : await db.rpc("essay_ai_sources",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:essay.student_id,p_family:true},READ_ONLY);
 if(sourceResult.error || familySourceResult.error) {
  logQueryErrors("getEssayDraftingContext",family?{familySources:familySourceResult}:{sources:sourceResult,familySources:familySourceResult});
  throw new Error("Unable to review outline citations");
 }
 const provenance = candidate ? reviewEssayProvenance(candidate.ai_source_refs ?? [],essaySourceSchema.array().parse(sourceResult.data),essaySourceSchema.array().parse(familySourceResult.data),essay.student_id,board.surface) : null;
 if(provenance && board.surface==="student" && !provenance.available) {
  const access=await db.rpc("essay_ai_sources_ready",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:essay.student_id,p_refs:provenance.refs,p_family:false,p_current:false});
  if(access.error)throw new Error("Unable to check outline context access");provenance.available=access.data===true;
 }
 const stale = !!candidate && (!outlineContextCurrent(candidate.context_versions,context) || provenance?.current===false);
 const familyReady = outlineFamilyReady(essay.visibility_scope,row.plan,context,allEntries) && (row.plan?.provenance?.familyReady ?? true);
 const outline = candidate && provenance && (board.surface === "staff" || (family ? provenance.familyReady : provenance.available)) && (!family || (candidate.family_shared && candidate.review_state === "confirmed" && !stale && familyReady)) ? {...candidate,provenance,context_versions:family?null:candidate.context_versions} : null;
 const signal = planningSignals(board).signals.get(row.id)!;
 const versions = versionResult.data ?? [];
 if (!family && essay.submitted_version_id && !versions.some(v=>v.id===essay.submitted_version_id)) {
  const extra = await db.from("essay_draft_versions").select("id,version_number,body,commentary,created_at,created_by_user_id,users:created_by_user_id(first_name,last_name),essay_drafts!essay_draft_versions_essay_draft_id_fkey!inner(firm_id)").eq("id",essay.submitted_version_id).eq("essay_draft_id",essayId).eq("essay_drafts.firm_id",ctx.firmId).maybeSingle();
  if(extra.error)throw new Error("Unable to load the submitted version");if(extra.data)versions.push(extra.data);
 }
 return {essayId,studentId:essay.student_id,decisionHref:essay.application_phase === "post_decision" && essay.application_id ? `${board.surface === "staff" ? "/applications" : `/${board.surface}-applications`}/${essay.application_id}/decisions` : null,surface:board.surface,canEdit:board.canEdit,canAssignRevisions:board.canAssign&&["student","family","firm"].includes(essay.visibility_scope)&&!["approved","final"].includes(essay.status),
  row,entries,outline,context:family?null:context,outlineStale:!family&&stale,sourcesStale:!family&&signal.sourcesChanged,requirementsChanged:row.requirementsChanged,materialNeedsReview:!family&&signal.materialReview,familyReady:!family&&familyReady,
  versions:versions.map(v=>({id:v.id,number:v.version_number,body:v.body??"",submitted:v.id===essay.submitted_version_id||(submissionResult.data??[]).some(s=>s.version_id===v.id),latestSubmitted:v.id===essay.submitted_version_id,submittedAt:(submissionResult.data??[]).find(s=>s.version_id===v.id)?.submitted_at??null,createdAt:v.created_at,
   ...versionAuthor(v.users,v.created_by_user_id===ctx.dbUserId),
   // A version note is shown to the counseling team and to the person who wrote it.
   note:board.surface==="staff"||v.created_by_user_id===ctx.dbUserId?v.commentary??null:null})),
  tasks:(taskResult.data??[]).filter(t=>board.surface==="staff"||(!t.owner_pending&&["student","family","firm"].includes(t.visibility_scope))).map(t=>({id:t.id,feedbackId:t.essay_feedback_id!,title:t.title,status:t.status,ownerPending:t.owner_pending}))};
}

/** A read-only readiness projection. Access is checked before querying and
 * audience filters apply even when the local service fallback bypasses RLS. */
export async function getApplicationReadiness(studentId: string) {
  const board = await getEssayPlanningBoard(studentId);
  if (!board) return null;
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;
  const db = getDb();
  const hiddenCoachTasks=await hiddenCoachingTaskIds(db,ctx);

  let taskQuery = coachingTaskScope(db.from("tasks")
    .select("id,title,status,due_at,due_on,owner_pending,owner_role,assigned_user_id,visibility_scope,application_id,related_entity_type,related_entity_id,workflow_step_id"),hiddenCoachTasks)
    .eq("firm_id",ctx.firmId).eq("student_id",studentId).is("archived_at",null)
    .in("status",TASK_OPEN_STATUSES).order("due_at",{ascending:true,nullsFirst:false});
  if (board.surface !== "staff") taskQuery = taskQuery.eq("owner_pending",false).in("visibility_scope",board.surface === "student" ? ["student","family","firm"] : ["family","firm"]);
  const [applications,tasks,firm,workflows] = await Promise.all([
    db.from("applications").select("id,student_college_id,stage,deadline_at,application_type,checklist_json,colleges(name)")
      .eq("firm_id",ctx.firmId).eq("student_id",studentId),
    taskQuery,
    db.from("firms").select("timezone").eq("id",ctx.firmId).single(),
    db.from("student_workflows").select("student_college_id,student_workflow_steps(id)")
      .eq("firm_id",ctx.firmId).eq("student_id",studentId),
  ]);
  if (applications.error || tasks.error || firm.error || workflows.error) throw new Error("Unable to load application readiness");
  const essayIds = new Set(board.rows.flatMap(row => row.essay ? [row.essay.id] : []));
  const workflowSchools = new Map((workflows.data ?? []).flatMap(w => w.student_workflow_steps.map(step => [step.id, w.student_college_id] as const)));
  const signals = planningSignals(board).signals;
  return {
    student:board.student, surface:board.surface, schools:board.schools, today:firmTodayIso(Date.now(),firm.data?.timezone || "America/New_York"),
    rows:board.rows.map(row=>({id:row.id,schoolId:row.schoolId,title:row.title,requirement:row.requirement,
      essay:row.essay ? {id:row.essay.id,status:row.essay.status,applicationId:row.essay.application_id} : null,requirementsChanged:row.requirementsChanged,planningNeedsReview:board.surface !== "family" && !!signals.get(row.id)?.needsReview})),
    applications:(applications.data??[]).map(a=>({id:a.id,studentCollegeId:a.student_college_id,stage:a.stage,deadline:a.deadline_at,round:a.application_type,collegeName:(Array.isArray(a.colleges)?a.colleges[0]:a.colleges)?.name??"College",checklist:parseChecklist(a.checklist_json)})),
    tasks:(tasks.data??[]).filter(t=>t.related_entity_type!=="essay" || !t.related_entity_id || essayIds.has(t.related_entity_id))
      .map(t=>({id:t.id,title:t.title,status:t.status,dueOn:t.due_on,dueAt:t.due_at,applicationId:t.application_id,entityType:t.related_entity_type,entityId:t.related_entity_id,schoolId:t.workflow_step_id ? workflowSchools.get(t.workflow_step_id) ?? null : null,ownerPending:t.owner_pending,ownerRole:t.owner_role,isMine:t.assigned_user_id===ctx.dbUserId})),
  };
}

/** Final review keeps all source access checks server-side, including with the
 * local service fallback. Parents never receive draft packets or review checks. */
export async function getApplicationFinalReview(applicationId: string, requestedGeneralIds?: string[]) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;
  const db = getDb();
  const { requireApplicationReviewAccess, canEditApplicationReview } = await import("../auth/application-review");
  let app;
  try { app = await requireApplicationReviewAccess(db, ctx, applicationId); }
  catch (error) { if (error instanceof AuthorizationError) return null; throw error; }
  const surface = ctx.role === "student" ? "student" as const : ctx.role === "parent_guardian" ? "family" as const : "staff" as const;
  const firm = await db.from("firms").select("timezone").eq("id", ctx.firmId).single();
  if (firm.error) throw new Error("Unable to load application calendar");
  const timezone = firm.data?.timezone || "America/New_York";
  const { data: stored, error } = await db.from("application_review_packets")
    .select("id,application_id,number,revision,fingerprint,manifest,created_at,student_approved_at,counselor_approved_at,family_shared,submitted_on,submission_platform,submission_confirmation,recorded_at")
    .eq("firm_id", ctx.firmId).eq("student_id", app.student_id).eq("application_id", app.id).order("number", { ascending: false }).limit(20);
  if (error) throw new Error("Unable to load application review packets");
  const packets: import("../applications/final-review").ReviewPacket[] = [];
  for (const packet of stored ?? []) {
    if (surface !== "staff") {
      if (surface === "family" && (!packet.family_shared || !packet.student_approved_at)) continue;
      const visible = await db.rpc("application_packet_visible", { p_firm: ctx.firmId, p_student: app.student_id, p_manifest: packet.manifest, p_family: surface === "family" });
      if (visible.error) throw new Error("Unable to check packet sharing");
      if (!visible.data) continue;
    }
    packets.push({ ...packet, preparedOn: firmTodayIso(Date.parse(packet.created_at), timezone), current: surface === "family" ? null : false });
  }
  let preview: import("../applications/final-review").ReviewPreview | null = null;
  let generalEssays: { id: string; title: string }[] = [];
  if (surface !== "family") {
    const general = await db.from("essay_drafts").select("id,title")
      .eq("firm_id", ctx.firmId).eq("student_id", app.student_id).is("application_id", null).is("student_college_id", null)
      .in("visibility_scope", ["student", "family", "firm"]).order("id").limit(201);
    if (general.error || (general.data?.length ?? 0) > 200) throw new Error("Unable to load general essay choices");
    generalEssays = (general.data ?? []).map(e => ({ id: e.id, title: e.title || "Untitled response" }));
    const selected = requestedGeneralIds ?? (packets[0]?.manifest.generalEssayIds ?? []).filter(id => generalEssays.some(e => e.id === id));
    const result = await db.rpc("application_review_preview", { p_firm: ctx.firmId, p_actor: ctx.dbUserId, p_application: app.id, p_general: selected });
    if (result.error) throw new Error("Unable to load final review. Refresh your essay selection.");
    preview = result.data as import("../applications/final-review").ReviewPreview;
    if (packets[0] && packets[0].id === app.latest_review_packet_id) packets[0].current = packets[0].fingerprint === preview.fingerprint;
  }
  const college = Array.isArray(app.colleges) ? app.colleges[0] : app.colleges;
  const student = Array.isArray(app.students) ? app.students[0] : app.students;
  return { application: { id: app.id, studentId: app.student_id, college: college?.name ?? "College", studentName: student ? `${student.first_name} ${student.last_name}` : "Student",
    stage: app.stage, submittedAt: app.submitted_at, round: app.application_type }, surface, canEdit: canEditApplicationReview(ctx.role),
    preview, packets, generalEssays, today: firmTodayIso(Date.now(), timezone) };
}

/** Read all compact rows in deterministic pages; API row limits must not hide urgent work. */
async function caseloadReadAll<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 500) {
    const result = await fetchPage(from, from + 499);
    if (result.error) throw new Error("Unable to load counselor caseload");
    rows.push(...(result.data ?? []));
    if (!result.data || result.data.length < 500) return rows;
  }
}

/** Staff only. The assignment scope is resolved before reading student metadata;
 * filters never broaden it, including when getDb uses the local service fallback. */
export async function getCounselorCaseload(filters: import("../applications/caseload").CaseloadFilters = {}) {
  const ctx = await resolveUserAndFirm();
  if (!ctx || !isStaffRole(ctx.role)) return null;
  const db = getDb(), scope = await getAssignedStudentIds(ctx);
  const students = await caseloadReadAll((from,to) => {
    let q = db.from("students").select("id,first_name,last_name,graduation_year").eq("firm_id",ctx.firmId).is("archived_at",null).order("id");
    if(scope!==null) q=q.in("id",scope.length?scope:["00000000-0000-0000-0000-000000000000"]);
    return q.range(from,to);
  });
  const firm = await db.from("firms").select("timezone").eq("id",ctx.firmId).single();
  if(firm.error) throw new Error("Unable to load counselor caseload");
  const source: import("../applications/caseload").CaseloadSource = {students,assignments:[],colleges:[],applications:[],essays:[],tasks:[],workflows:[],sets:[],followThrough:[],nextSteps:[]};
  // Batch by student to keep URL sizes bounded, without one board query per student
  // or fetching the underlying essay/interview/story content.
  for(let start=0;start<students.length;start+=100) {
    const ids=students.slice(start,start+100).map(s=>s.id);
    const [assignments,colleges,applications,essays,tasks,workflows,followThrough,nextSteps] = await Promise.all([
      caseloadReadAll((from,to)=>db.from("student_staff_assignments").select("id,student_id,user_id,assignment_type,is_primary,users:user_id(first_name,last_name)").eq("firm_id",ctx.firmId).in("student_id",ids).order("id").range(from,to)),
      caseloadReadAll((from,to)=>db.from("student_colleges").select("id,student_id,college_id,colleges(name,scorecard_id)").eq("firm_id",ctx.firmId).in("student_id",ids).order("id").range(from,to)),
      caseloadReadAll((from,to)=>db.from("applications").select("id,student_id,student_college_id,college_id,deadline_at,deadline_source,stage,checklist_json,decision_result,decision_revision,student_colleges(deposit_status),colleges(name)").eq("firm_id",ctx.firmId).in("student_id",ids).order("id").range(from,to)),
      caseloadReadAll((from,to)=>db.from("essay_drafts").select("id,student_id,student_college_id,application_id,title,status,library_prompt_id,library_prompt_slot").eq("firm_id",ctx.firmId).in("student_id",ids).order("id").range(from,to)),
      caseloadReadAll((from,to)=>db.from("tasks").select("id,student_id,title,status,application_id,related_entity_type,related_entity_id,workflow_step_id,due_on,due_at,owner_role,owner_pending,users:assigned_user_id(first_name,last_name)").eq("firm_id",ctx.firmId).in("student_id",ids).is("archived_at",null).in("status",TASK_OPEN_STATUSES).order("id").range(from,to)),
      caseloadReadAll((from,to)=>db.from("student_workflows").select("id,student_id,student_college_id,student_workflow_steps(id)").eq("firm_id",ctx.firmId).in("student_id",ids).order("id").range(from,to)),
      caseloadReadAll((from,to)=>db.from("application_follow_through_items").select("id,student_id,application_id,kind,status,title,family_shared").eq("firm_id",ctx.firmId).in("student_id",ids).order("id").range(from,to)),
      caseloadReadAll((from,to)=>db.from("application_next_steps").select("id,student_id,application_id,kind,status,title,decision_revision,due_on").eq("firm_id",ctx.firmId).in("student_id",ids).order("id").range(from,to)),
    ]);
    source.assignments.push(...assignments.map(a=>{const u=Array.isArray(a.users)?a.users[0]:a.users;return {...a,name:u?`${u.first_name} ${u.last_name}`:"Assigned counselor"};}));
    source.colleges.push(...colleges.map(c=>{const v=Array.isArray(c.colleges)?c.colleges[0]:c.colleges;return {...c,name:v?.name??"College",scorecard_id:v?.scorecard_id??null};}));
    source.applications.push(...applications.map(a=>{const c=Array.isArray(a.colleges)?a.colleges[0]:a.colleges;const list=Array.isArray(a.student_colleges)?a.student_colleges[0]:a.student_colleges;return {...a,name:c?.name??"College",deposit_status:list?.deposit_status??null};}));
    source.essays.push(...essays);source.workflows.push(...workflows);source.followThrough!.push(...followThrough);source.nextSteps!.push(...nextSteps);
    source.tasks.push(...tasks.map(t=>{const u=Array.isArray(t.users)?t.users[0]:t.users;return {...t,ownerName:u?`${u.first_name} ${u.last_name}`:null};}));
  }
  const scorecards=[...new Set(source.colleges.flatMap(c=>c.scorecard_id==null?[]:[c.scorecard_id]))];
  for(let start=0;start<scorecards.length;start+=100) source.sets.push(...await caseloadReadAll((from,to)=>db.from("college_prompt_sets")
    .select("id,firm_id,scorecard_id,entry_year,coverage,review_state,college_library_prompts(id,prompt_key,requirement)")
    .or(`firm_id.is.null,firm_id.eq.${ctx.firmId}`).eq("review_state","published").in("scorecard_id",scorecards.slice(start,start+100)).order("id").range(from,to)));
  const now=Date.now(),today=firmTodayIso(now,firm.data?.timezone||"America/New_York");
  const {caseloadRows,filterCaseload}=await import("../applications/caseload");
  return {...filterCaseload(caseloadRows(source,today,now),source,filters),today,firmWide:scope===null};
}

/** Post-submission tracking; never selects packet bodies or private coaching. */
export async function getApplicationFollowThrough(applicationId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;
  const db = getDb();
  const { requireApplicationReviewAccess, canEditApplicationReview } =
    await import("../auth/application-review");
  const { taskOwnerChoices } = await import("../auth/task-owner");
  const { followThroughPath } = await import("../applications/follow-through");
  let app;
  try {
    app = await requireApplicationReviewAccess(db, ctx, applicationId);
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
  const surface =
    ctx.role === "student"
      ? ("student" as const)
      : ctx.role === "parent_guardian"
        ? ("family" as const)
        : ("staff" as const);
  const stored = await caseloadReadAll((from, to) => {
    let q = db
      .from("application_follow_through_items")
      .select(
        "id,kind,title,status,sent_on,received_on,checked_on,portal_url,notes,evidence_document_id,family_shared,revision,created_at,updated_at",
      )
      .eq("firm_id", ctx.firmId)
      .eq("student_id", app.student_id)
      .eq("application_id", app.id)
      .order("id")
      .range(from, to);
    if (surface === "family") q = q.eq("family_shared", true);
    return q;
  });
  const documents = await db
    .from("documents")
    .select("id,title,visibility_scope")
    .eq("firm_id", ctx.firmId)
    .eq("student_id", app.student_id)
    .is("archived_at", null)
    .in(
      "visibility_scope",
      surface === "family" ? ["family", "firm"] : ["student", "family", "firm"],
    )
    .order("title");
  const firm = await db
    .from("firms")
    .select("timezone")
    .eq("id", ctx.firmId)
    .single();
  if (documents.error || firm.error)
    throw new Error("Unable to load follow-through resources");
  const tasks = await caseloadReadAll((from, to) => {
    let q = db
      .from("tasks")
      .select(
        "id,follow_through_item_id,title,status,due_on,notice_revision,assigned_user_id,owner_role,users:assigned_user_id(first_name,last_name)",
      )
      .eq("firm_id", ctx.firmId)
      .eq("student_id", app.student_id)
      .eq("application_id", app.id)
      .not("follow_through_item_id", "is", null)
      .is("archived_at", null)
      .order("id")
      .range(from, to);
    if (surface !== "staff")
      q = q
        .eq("owner_pending", false)
        .in(
          "visibility_scope",
          surface === "family" ? ["family"] : ["student", "family"],
        );
    return q;
  });
  const options =
    surface === "staff" && canEditApplicationReview(ctx.role)
      ? (await taskOwnerChoices(db, ctx, app.student_id)).filter(
          (o) => o.ready && o.role !== "read_only_staff",
        )
      : surface === "student"
        ? [{ id: ctx.dbUserId, name: "Me", role: "student", ready: true }]
        : [];
  const college = Array.isArray(app.colleges) ? app.colleges[0] : app.colleges;
  const student = Array.isArray(app.students) ? app.students[0] : app.students;
  const documentHref = (id: string) =>
    surface === "staff"
      ? `/students/${app.student_id}/documents#document-${id}`
      : `/${surface}-documents#document-${id}`;
  return {
    application: {
      id: app.id,
      studentId: app.student_id,
      college: college?.name ?? "College",
      student: student
        ? `${student.first_name} ${student.last_name}`
        : "Student",
      stage: app.stage,
    },
    surface,
    canEdit: canEditApplicationReview(ctx.role),
    submitted: ["submitted", "under_review", "decision_received"].includes(
      app.stage,
    ),
    today: firmTodayIso(Date.now(), firm.data?.timezone || "America/New_York"),
    owners: options,
    documents: documents.data.map((d) => ({
      id: d.id,
      title: d.title,
      href: documentHref(d.id),
    })),
    items: stored
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((item) => {
        const evidence = documents.data.find(
          (d) => d.id === item.evidence_document_id,
        );
        // Do not send an inaccessible attachment ID/title to a portal or widen its audience.
        return {
          ...item,
          kind: item.kind as import("../applications/follow-through").FollowThroughKind,
          evidence_document_id: evidence?.id ?? null,
          evidence: evidence
            ? {
                id: evidence.id,
                title: evidence.title,
                href: documentHref(evidence.id),
              }
            : null,
          attachmentUnavailable:
            surface !== "family" && !!item.evidence_document_id && !evidence,
          tasks: tasks
            .filter((t) => t.follow_through_item_id === item.id)
            .map((t) => {
              const user = Array.isArray(t.users) ? t.users[0] : t.users;
              return {
                id: t.id,
                status: t.status,
                dueOn: t.due_on,
                revision: t.notice_revision,
                ownerId: t.assigned_user_id,
                owner: user
                  ? `${user.first_name} ${user.last_name}`
                  : "Responsible person",
                parentOwner: t.owner_role === "parent_guardian",
                href: taskPath(t.id, surface),
              };
            }),
        };
      }),
    href: followThroughPath(app.id, surface),
    reviewHref: `${surface === "staff" ? "/applications" : `/${surface}-applications`}/${app.id}/review`,
    documentsHref:
      surface === "staff"
        ? `/students/${app.student_id}/documents`
        : `/${surface}-documents`,
  };
}


/** Decision facts retain the existing family audience; working steps are independently consented. */
export async function getApplicationDecisions(applicationId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return null;
  const db = getDb();
  const { requireDecisionAccess } = await import(
    "../auth/application-decisions"
  );
  const { canCounselInterview } = await import("../auth/interview");
  const { canEditApplicationReview } = await import(
    "../auth/application-review"
  );
  const { taskOwnerChoices } = await import("../auth/task-owner");
  const { decisionWorkspacePath, decisionStepKind } = await import(
    "../applications/decisions"
  );
  let app;
  try {
    ({ application: app } = await requireDecisionAccess(
      db,
      ctx,
      applicationId,
    ));
  } catch (e) {
    if (e instanceof AuthorizationError) return null;
    throw e;
  }
  const surface =
    ctx.role === "student"
      ? ("student" as const)
      : ctx.role === "parent_guardian"
        ? ("family" as const)
        : ("staff" as const);
  const [current, history, stored, documents, essays, tasks, firm] =
    await Promise.all([
      db
        .from("applications")
        .select(
          "decision_result,decision_at,decision_revision,student_colleges(deposit_status)",
        )
        .eq("firm_id", ctx.firmId)
        .eq("id", app.id)
        .single(),
      caseloadReadAll((from, to) =>
        db
          .from("application_decision_events")
          .select(
            "id,revision,result,decided_on,deposit_status,origin,recorded_at,users:recorded_by_user_id(first_name,last_name)",
          )
          .eq("firm_id", ctx.firmId)
          .eq("student_id", app.student_id)
          .eq("application_id", app.id)
          .order("revision", { ascending: false })
          .range(from, to),
      ),
      caseloadReadAll((from, to) => {
        let q = db
          .from("application_next_steps")
          .select(
            "id,kind,title,status,due_on,completed_on,notes,essay_id,document_id,decision_revision,family_shared,revision,created_at,updated_at,template_key",
          )
          .eq("firm_id", ctx.firmId)
          .eq("student_id", app.student_id)
          .eq("application_id", app.id)
          .order("id")
          .range(from, to);
        if (surface === "family") q = q.eq("family_shared", true);
        return q;
      }),
      db
        .from("documents")
        .select("id,title")
        .eq("firm_id", ctx.firmId)
        .eq("student_id", app.student_id)
        .is("archived_at", null)
        .in(
          "visibility_scope",
          surface === "family"
            ? ["family", "firm"]
            : ["student", "family", "firm"],
        )
        .order("title"),
      db
        .from("essay_drafts")
        .select("id,title,status,application_phase")
        .eq("firm_id", ctx.firmId)
        .eq("student_id", app.student_id)
        .eq("application_id", app.id)
        .in(
          "visibility_scope",
          surface === "family"
            ? ["family", "firm"]
            : ["student", "family", "firm"],
        )
        .order("title"),
      caseloadReadAll((from, to) => {
        let q = db
          .from("tasks")
          .select(
            "id,application_next_step_id,status,due_on,notice_revision,assigned_user_id,owner_role,users:assigned_user_id(first_name,last_name)",
          )
          .eq("firm_id", ctx.firmId)
          .eq("student_id", app.student_id)
          .eq("application_id", app.id)
          .not("application_next_step_id", "is", null)
          .is("archived_at", null)
          .order("id")
          .range(from, to);
        if (surface !== "staff")
          q = q
            .eq("owner_pending", false)
            .in(
              "visibility_scope",
              surface === "family" ? ["family"] : ["student", "family"],
            );
        return q;
      }),
      db.from("firms").select("timezone").eq("id", ctx.firmId).single(),
    ]);
  if (current.error || documents.error || essays.error || firm.error)
    throw new Error("Unable to load decision workspace");
  const college = Array.isArray(app.colleges) ? app.colleges[0] : app.colleges,
    student = Array.isArray(app.students) ? app.students[0] : app.students;
  const list = Array.isArray(current.data.student_colleges)
    ? current.data.student_colleges[0]
    : current.data.student_colleges;
  const kind = decisionStepKind(current.data.decision_result),
    active =
      app.stage === "decision_received" &&
      !!kind &&
      list?.deposit_status !== "declined";
  const docHref = (id: string) =>
    surface === "staff"
      ? `/students/${app.student_id}/documents#document-${id}`
      : `/${surface}-documents#document-${id}`;
  const essayHref = (id: string) =>
    `${surface === "staff" ? "/essays" : `/${surface}-essays`}/${id}`;
  return {
    application: {
      id: app.id,
      studentId: app.student_id,
      student: student
        ? `${student.first_name} ${student.last_name}`
        : "Student",
      college: college?.name ?? "College",
      stage: app.stage,
      result: current.data.decision_result as string | null,
      decidedOn: current.data.decision_at?.slice(0, 10) ?? null,
      revision: current.data.decision_revision as number,
      depositStatus: list?.deposit_status ?? "",
    },
    surface,
    canRecord: canCounselInterview(ctx.role),
    canEdit: canEditApplicationReview(ctx.role),
    active,
    kind,
    today: firmTodayIso(Date.now(), firm.data?.timezone || "America/New_York"),
    history: history.map((e) => {
      const u = Array.isArray(e.users) ? e.users[0] : e.users;
      return { ...e, recordedBy: u ? `${u.first_name} ${u.last_name}` : null };
    }),
    owners:
      surface === "staff" && canCounselInterview(ctx.role)
        ? (await taskOwnerChoices(db, ctx, app.student_id)).filter(
            (o) => o.ready && o.role !== "read_only_staff",
          )
        : surface === "student"
          ? [{ id: ctx.dbUserId, name: "Me", role: "student", ready: true }]
          : [],
    documents: documents.data.map((d) => ({ ...d, href: docHref(d.id) })),
    essays: essays.data.map((e) => ({ ...e, href: essayHref(e.id) })),
    items: stored
      .sort((a, b) => b.decision_revision - a.decision_revision || ["response","letter","updates","deposit","housing","transcript","orientation"].indexOf(a.template_key ?? "") - ["response","letter","updates","deposit","housing","transcript","orientation"].indexOf(b.template_key ?? "") || a.created_at.localeCompare(b.created_at))
      .map((item) => {
        const document = documents.data.find((d) => d.id === item.document_id),
          essay = essays.data.find((e) => e.id === item.essay_id);
        return {
          ...item,
          kind: item.kind as import("../applications/decisions").NextStepKind,
          current:
            active &&
            item.decision_revision === current.data.decision_revision &&
            item.kind === kind,
          // Strip inaccessible IDs as well as titles. Editing can preserve an unavailable link without disclosing it.
          document_id: document?.id ?? null,
          essay_id: essay?.id ?? null,
          document: document
            ? { ...document, href: docHref(document.id) }
            : null,
          essay: essay ? { ...essay, href: essayHref(essay.id) } : null,
          documentUnavailable:
            surface !== "family" && !!item.document_id && !document,
          essayUnavailable: surface !== "family" && !!item.essay_id && !essay,
          tasks: tasks
            .filter((t) => t.application_next_step_id === item.id)
            .map((t) => {
              const u = Array.isArray(t.users) ? t.users[0] : t.users;
              return {
                id: t.id,
                status: t.status,
                dueOn: t.due_on,
                revision: t.notice_revision,
                ownerId: t.assigned_user_id,
                owner: u
                  ? `${u.first_name} ${u.last_name}`
                  : "Responsible person",
                parentOwner: t.owner_role === "parent_guardian",
                href: taskPath(t.id, surface),
              };
            }),
        };
      }),
    href: decisionWorkspacePath(app.id, surface),
    followThroughHref: `${surface === "staff" ? "/applications" : `/${surface}-applications`}/${app.id}/follow-through`,
    applicationHref:
      surface === "staff"
        ? `/applications/${app.id}`
        : `/${surface}-applications`,
    costHref:
      surface === "staff"
        ? `/students/${app.student_id}/colleges`
        : surface === "family"
          ? "/family-applications"
          : null,
  };
}

function reviewEssayProvenance(refs: unknown, sources: z.infer<typeof essaySourceSchema>[], familySources: z.infer<typeof essaySourceSchema>[], studentId: string, surface: "staff" | "student" | "family"): EssayProvenance {
 const parsed = contextReferenceSchema.array().max(20).parse(refs);
 const citations = parsed.map(ref=>essayCitation(sources.find(s=>contextKey(s)===contextKey(ref)),ref,studentId,surface));
 return {refs:parsed,citations,current:citations.every(c=>c.current),available:parsed.every(ref=>sources.some(s=>contextKey(s)===contextKey(ref))),familyReady:parsed.every(ref=>familySources.some(s=>contextKey(s)===contextKey(ref)&&s.revision===ref.revision&&s.stamp===ref.stamp))};
}

/** Explicit role/assignment and source checks also protect local getDb fallback. */
export async function getEssayAiWorkspace(essayId: string): Promise<EssayAiWorkspace> {
 const ctx=await resolveUserAndFirm(); if(!ctx) throw new AuthorizationError("Please sign in");
 const db=getDb(); const essay=await requireEssayAiAccess(db,ctx,essayId);
 const drafting=await getEssayDraftingContext(essayId); if(!drafting) throw new AuthorizationError("Essay planning is unavailable");
 const [boundaries,sourceResult,stampResult,requestsResult,familyResult]=await Promise.all([
  loadEssayBoundaries(db,ctx,essay.student_id),
  db.rpc("essay_ai_sources",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:essay.student_id,p_family:false},READ_ONLY),
  db.rpc("essay_ai_task_stamp",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_essay:essayId}),
  db.from("essay_ai_requests").select("id,mode,source_refs,task_stamp,result,created_at").eq("firm_id",ctx.firmId).eq("student_id",essay.student_id).eq("essay_id",essayId).eq("owner_user_id",ctx.dbUserId).eq("status","ready").gte("created_at",new Date(Date.now()-30*86400000).toISOString()).order("created_at",{ascending:false}).limit(20),
  db.rpc("essay_ai_sources",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:essay.student_id,p_family:true},READ_ONLY),
 ]);
 if(sourceResult.error||stampResult.error||requestsResult.error||familyResult.error) {
  logQueryErrors("getEssayAiWorkspace",{sources:sourceResult,stamp:stampResult,requests:requestsResult,familySources:familyResult});
  throw new Error("Unable to load essay planning assistance");
 }
 const sources=essaySourceSchema.array().parse(sourceResult.data), taskStamp=z.string().regex(/^[a-f0-9]{32}$/).parse(stampResult.data);
 const requests:EssayAiRequest[]=[];
 for(const request of requestsResult.data??[]) {
  if(request.task_stamp!==taskStamp||!(request.mode==="story_matches"||request.mode==="outline"))continue;
  try {
   const refs=contextReferenceSchema.array().max(20).parse(request.source_refs), selected=selectEssaySources(sources,refs);
   const result=validateEssayAssistance(request.result,request.mode,selected,drafting.row.entryIds);
   requests.push({id:request.id,mode:request.mode,source_refs:refs,result,created_at:request.created_at});
  } catch { /* Source withdrawal suppresses derived text, including fallback. */ }
 }
 return {drafting:{essayId:drafting.essayId,studentId:drafting.studentId,surface:drafting.surface,row:drafting.row,entries:drafting.entries,outline:drafting.outline},sources,taskStamp,requests,offLimitTopics:boundaryTopics(boundaries.filter(b=>b.source==="student")),familySourceKeys:essaySourceSchema.array().parse(familyResult.data).map(contextKey)};
}

/** Only the chosen saved body is returned to coaching; working text is separate. */
export async function getEssayCoachingWorkspace(essayId: string, versionId: string): Promise<CoachingWorkspace> {
 const ctx=await resolveUserAndFirm(); if(!ctx) throw new AuthorizationError("Please sign in");
 if(!z.uuid().safeParse(versionId).success) throw new AuthorizationError("Choose a saved draft version");
 const db=getDb(), essay=await requireEssayWriteAccess(db,ctx,essayId);
 await requireEssayAiAccess(db,ctx,essayId);
 const [promptResult,versionResult,sourceResult,stampResult,requestResult]=await Promise.all([
  db.from("essay_drafts").select("prompt_text,word_count_limit,word_count_target,character_count_limit").eq("firm_id",ctx.firmId).eq("id",essayId).single(),
  db.from("essay_draft_versions").select("id,version_number,body,essay_drafts!essay_draft_versions_essay_draft_id_fkey!inner(firm_id)").eq("essay_draft_id",essayId).eq("id",versionId).eq("essay_drafts.firm_id",ctx.firmId).single(),
  db.rpc("essay_ai_sources",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_student:essay.student_id,p_family:false},READ_ONLY),
  db.rpc("essay_coach_stamp",{p_firm:ctx.firmId,p_actor:ctx.dbUserId,p_essay:essayId,p_version:versionId}),
  db.from("essay_coach_requests").select("id,source_refs,task_stamp,result,used_indices,created_at").eq("firm_id",ctx.firmId).eq("student_id",essay.student_id).eq("essay_id",essayId).eq("version_id",versionId).eq("owner_user_id",ctx.dbUserId).eq("status","ready").gte("created_at",new Date(Date.now()-30*86400000).toISOString()).order("created_at",{ascending:false}).limit(20),
 ]);
 if([promptResult,versionResult,sourceResult,stampResult,requestResult].some(r=>r.error)||!promptResult.data||!versionResult.data)throw new Error("Unable to load saved-version coaching");
 const sources=essaySourceSchema.array().parse(sourceResult.data),taskStamp=z.string().regex(/^[a-f0-9]{32}$/).parse(stampResult.data);
 const version={id:versionResult.data.id,number:versionResult.data.version_number,body:versionResult.data.body??""};
 const requests:CoachingWorkspace["requests"]=[];
 for(const r of requestResult.data??[]) {
  try {
   if(r.task_stamp!==taskStamp)continue;
   const refs=contextReferenceSchema.array().min(1).max(20).parse(r.source_refs),selected=selectEssaySources(sources,refs);
   requests.push({id:r.id,versionId,refs,result:validateCoaching(r.result,version,selected),used:z.number().int().nonnegative().array().parse(r.used_indices),createdAt:r.created_at});
  }catch{/* Withheld or changed context suppresses derived private output. */}
 }
 const surface=ctx.role==="student"?"student":"staff";
 return {essayId,studentId:essay.student_id,surface,version,latestVersionNumber:essay.current_version_number,
  prompt:{text:promptResult.data.prompt_text??"",wordLimit:promptResult.data.word_count_limit??promptResult.data.word_count_target,characterLimit:promptResult.data.character_count_limit},
  taskStamp,sources,citations:sources.map(s=>essayCitation(s,s,essay.student_id,surface)),requests};
}

function coachingTaskScope<T extends {not:(column:string,operator:string,value:unknown)=>unknown}>(query:T,hidden:string[]):T {
 if(hidden.length)query.not("id","in",`(${hidden.join(",")})`);
 return query;
}
