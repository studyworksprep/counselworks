# CounselWorks Fix Plan — Golden Path + Security Remediation

**Status:** Phases 0–13 implemented; migrations through 00041 applied in
production. Whether the deployed Stripe keys are live-mode is an operator check
(§15 status).
**RLS enforcement is ON in production** as of 2026-08-12 —
`SUPABASE_USER_SCOPED_DB=true`, Supabase third-party auth pointed at the Clerk
production instance (`clerk.counselworks.io`), verified across all three
personas for reads and writes (§14). Phases 12–13 remain planned (§15–16):
billing/invoicing → product depth. **Phase 0:** dead modules removed;
ESLint/Vitest/Playwright + CI with migration verification and two-firm fixtures.
Phase 1: RLS foundation (migration 00016), user-scoped client behind
`SUPABASE_USER_SCOPED_DB` (rollout steps in `docs/SECURITY.md`), central
authorization module wired into documents/messages/tasks, staff dropdown role
filter, download access logging, and the SQL isolation suite in CI. Phase 2:
family-portal invitations end-to-end (migration 00017, sendParentInvite +
resend/revoke, per-member controls on the family page), placeholder-prefix
unification, both claim paths mark invitations accepted, auto-provisioning
gated so invitees can never become new firm owners, `manage_clients` permission
lets plain counselors invite their own clients, and the silent student-email
discard is removed. Phase 3: participant-based conversations with derived
visibility (clients reachable at last), portal-initiated threads, message read
tracking + unread badges + polling, new-message email notifications (Inngest),
task visibility controls + document-request type + student personal tasks,
meetings with client attendees (edit-safe defaults, summaries, delete confirm,
attendees in portals), general student/family notes with staff/family
visibility + portal "notes from your counselor" cards, and portal document
upload (migration 00018). Phase 4: migration 00019 adds the five profile
columns the scorer/fit analysis always expected (unbreaking recommendations,
fit chips, and the research-notes UI) plus intake tracking and portal
self-update RLS policies; counselor Profile & Preferences editor with
test/activity/award record editors; student portal intake and parent family
intake with completion status; the scorer extracted pure and unit-tested
(different profiles → different rankings); honest "profile-based" labeling;
add-to-list from Discover/Recommend; and a list balance nudge. GPA was
deliberately NOT added to the scorer: the catalog has no admitted-GPA data to
compare against. Phase 5: migration 00020 normalizes application_type to the
short round codes with a CHECK constraint (shared enum module), adds the
recommenders table, and opens student editing of shared essay drafts at the
RLS layer; /applications/[id] detail page with editable deadline/round,
seeded requirements checklist (aid/round aware) with completion on kanban
cards, and a decision modal that syncs the college-list row, records deposit
status, populates the decision reports, and optionally spawns a LOCI
follow-up task; essays default to student-visible with sharing controls,
college linking (auto-linking the matching application), a student portal
editor with save-as-version and a submit-for-review loop (drafts lock at
approved/final); recommender tracking card on the student page. Golden-path
E2E steps 1–11 and 12 are feature-complete but stay `fixme` pending Clerk
test-auth plumbing (a Clerk dev instance + E2E_BASE_URL in CI). Phase 6:
application-deadline reminder cron (daily digest to each student's counselor,
7-day window); all orphaned automation deleted (generic email/invitation/
deadline/digest jobs, the enqueueJob bridge, the broken refreshReportsJob and
its producers, and the never-triggered bulk-sync event handler) — every
registered Inngest function now has a producer or a cron; workflow lifecycle
sync (not_started → in_progress → completed) wired into every step change and
the nightly sweep; staff step complete/skip controls on the student page; real
audit events (invites, applications, decisions, documents, meetings, workflow
application) feeding the dashboard's Recent Activity panel plus a caseload-by-
counselor panel rendering previously computed-and-dropped data; family
dashboard "Progress by Student" section (applications with stage/checklist/
deadline + workflow progress bars); reports stage colors fixed to the stages
the kanban actually writes. Phases 7–10 (§10–13) were produced
by a July 2026 second-pass audit that re-walked the golden path as a counselor
(six parallel reviews: shell/home, client management, college planning +
applications, essays/tasks/workflows/calendar, messaging/documents/reports,
and a design-system pass). The former deferred backlog is redistributed into
Phase 10; §18 holds what remains deferred.
**Remaining work: Phase 13 (§16).** Phase 12 (billing & invoicing, §15) is
complete as of 2026-09-05: engagement billing schema (00035–00038), fee terms at
signing, per-installment invoices with archived PDFs, Stripe Connect payment
collection, the family payment surface, and the staff AR/aging view with
overdue reminders. The golden-path E2E gate is LIVE and GREEN end-to-end as of
2026-08-13 (7.10 complete — see §10 for the defect classes the first full walk
surfaced; `docs/E2E.md` for the runbook) and now runs through invoice + payment
(steps 3–4, signing and paying from the secure link in a never-signed-in browser).
**Scope basis:** Full codebase audit (July 2026) tracing the two-year client journey
(10th-grade signup → final decisions) through every route, server action, query, migration,
and background job.
**Assumption:** No production clients; no data-retention constraints. Breaking migrations are allowed.

---

## 1. Goal

Deliver one complete, secure "golden path": a counselor signs a new family, onboards the
student and parents into their portals, runs intake, manages the multi-year roadmap,
builds a college list, runs application season (applications, essays, deadlines), records
decisions, and keeps the family informed — entirely inside CounselWorks, with tenant
isolation enforced at the database and role/visibility rules enforced in one auditable place.

### The golden-path acceptance scenario (end state)

This scenario must pass as an automated E2E test (Playwright) and defines "done":

1. An **owner/admin** creates the family and a 10th-grade student as bare records — no
   onboarding done, no contracts signed, no portal invites — and **assigns a counselor**.
   Assignment is deliberately owner/admin-only (it requires seeing the full client
   roster); the counselor's golden path begins the moment the assignment lands. The
   **counselor** (role `counselor`, not owner/admin) signs in, sees only their assigned
   clients, adds two parents to the household, and performs every following step.
2. Counselor sends portal invitations to the **student and both parents**; all three accept
   and land in the correct portals (student portal / family portal). No manual DB steps.
   (Phase 10 extends this step with a two-party service-agreement e-signature before
   portal access — see 10.1.)
3. Counselor records intake data: profile fields (citizenship, budget range, aid interest,
   geographic preferences, target school type) and test scores. Recommendations and fit
   analysis reflect this data.
4. Counselor schedules a kickoff **meeting with the student and a parent as attendees**;
   it appears in both portals; editing the meeting does not silently drop data.
5. A parent **uploads a transcript** from the family portal; the counselor sees it. The
   counselor uploads a document visible to the family; the parent can download it —
   and cannot download staff-only documents by any means.
6. Counselor applies the **Sophomore Year Anchors** workflow; the student sees their tasks
   in the portal and completes one; the linked workflow step completes.
7. Counselor starts a **conversation with the parent**; the parent sees it in the family
   portal, replies, and the counselor is notified by email.
8. (Junior year) Counselor builds the college list from Discover/Recommend, with categories
   and rounds; fit analysis renders; counselor adds a research note and a general student note.
9. (Senior year) Counselor creates an application from the list; an **application detail
   page** shows an editable deadline and a requirements checklist; the per-college
   supplement workflow anchors to the real deadline.
10. Counselor creates an essay, **shares it with the student**; the student edits a draft in
    the portal; the counselor runs coach review and marks it final; the essay is linked to
    the college/application.
11. Counselor **records the decision** (accepted/waitlisted/denied + date); badges appear in
    both portals; the Decision Outcomes report populates.
12. **Isolation tests pass**: firm A cannot read firm B's rows even with an app-layer filter
    deliberately removed; a parent cannot read staff conversations, staff-only documents,
    or another family's data; a student cannot mutate another student's tasks.

---

## 2. Guiding decisions

1. **Fix in place; no rewrite.** The schema and the workflow/college/essay subsystems are
   sound. Defects are point defects at enumerable joints.
2. **Security lands first** (after hygiene). Every later phase touches the query layer;
   building features on the old god-mode client and then re-plumbing them would double work.
3. **RLS enforces tenancy + coarse role gates; the app enforces fine-grained visibility —
   centralized.** RLS policies stay simple and testable. All intra-firm visibility decisions
   (`visibility_scope`, participants, staff assignment scoping) move into one authorization
   module that every server action calls.
4. **The "hardcoded staff visibility" pattern is fixed as a pattern**, not per feature:
   every creation path that pins `visibility_scope: "staff"` gets an explicit, audited
   visibility decision (UI control or deliberate default).
5. **Dead code is deleted, not restored.** The unused `src/modules/*` service layers
   (families, students, colleges, applications, essays, tasks, meetings, notes, documents,
   messages, billing, assignments) reference nonexistent columns and mislead maintenance.
   The live architecture is `src/lib/db/queries.ts` + `src/lib/actions/*` (+ the three
   genuinely used modules: `permissions`, `reports`, `workflows`).

---

## 3. Phase 0 — Hygiene & test harness (prerequisite, ~1–2 days)

| # | Item | Details |
|---|------|---------|
| 0.1 | Delete dead module scaffolding | Remove unused `src/modules/{families,students,colleges,applications,essays,tasks,meetings,notes,documents,messages,billing,assignments}`. Keep `permissions`, `reports`, `workflows`. Verify with import grep; type-check must pass. |
| 0.2 | Test infrastructure | Add Vitest (unit/integration) + Playwright (E2E; Chromium is preinstalled in CI image). Add `test` scripts to `web/package.json`. |
| 0.3 | Local Supabase in CI | Use `supabase start` (CLI) in CI to run migrations + seed against a disposable Postgres. This is the substrate for RLS/isolation tests in Phase 1. |
| 0.4 | CI pipeline | GitHub Actions: lint, type-check, unit tests, migration apply, isolation tests, golden-path E2E (grown incrementally per phase). |
| 0.5 | Seed fixtures for tests | Two firms; each with owner, counselor, one family (2 parents), one student; cross-firm fixtures power every isolation assertion. |

**Exit criteria:** CI green on an empty test suite scaffold; dead modules gone; type-check clean.

---

## 4. Phase 1 — Security foundation (~5–8 days)

### Findings being fixed

- `public.firm_id()` is a stub reading a never-set session variable
  (`supabase/migrations/00001_initial_schema.sql:14–25`) → all RLS policies are decorative.
- Every query uses the service-role client, bypassing RLS
  (`src/lib/db/client.ts:7–24`; sole client used by `queries.ts` and `queue/functions.ts`).
- Known authorization holes (all check firm only, or nothing):
  - `getDocumentDownloadUrl` ignores `visibility_scope` (`src/lib/actions/documents.ts:94–99`)
  - `getConversationMessages` ignores participation (`src/lib/db/queries.ts:1877`)
  - `sendMessage` verifies nothing — inserts into any conversation (`src/lib/actions/messages.ts:79–87`)
  - `updateTaskStatus` checks firm only — any portal user can flip any task (`src/lib/actions/tasks.ts`)
- `getStaffForSelect` filters status but not role, leaking student accounts into staff
  dropdowns (`src/lib/db/queries.ts:1742`).
- `document_access_logs` records uploads only; downloads never logged.

### Work items

| # | Item | Details |
|---|------|---------|
| 1.1 | Clerk ↔ Supabase third-party auth | Configure Supabase to accept Clerk JWTs. New `createUserClient()` in `src/lib/db/client.ts` that passes the Clerk session token (`accessToken` option). The stub's session-variable approach does not work through supabase-js/PostgREST — the Clerk-token route replaces it. |
| 1.2 | Real `public.firm_id()` | Migration: rewrite as a `STABLE SECURITY DEFINER` lookup — Clerk `sub` from `auth.jwt()` → `users.auth_provider_user_id` → active `firm_memberships.firm_id`. Companion helpers `public.current_user_id()`, `public.current_role()`. |
| 1.3 | Policy review pass | Audit every table's policy: confirm `WITH CHECK` semantics on writes; add coarse role gates where cheap (e.g., portal roles get SELECT-only on staff-managed tables). Keep policies simple — tenancy + coarse role, nothing more. |
| 1.4 | Convert user-driven paths to the user client | Thread the client through `queries.ts`/actions (context param or per-request factory). **Service-role allowlist** (documented in code): Clerk webhook, Inngest jobs, invitation claiming/auto-provisioning (`resolve.ts`), Scorecard sync. Everything else runs as the user. |
| 1.5 | Central authorization module | `src/lib/auth/authorize.ts`: `requireStudentAccess`, `requireFamilyAccess`, `requireDocumentAccess` (visibility-aware), `requireConversationParticipant`, `requireTaskActor`, `requireStaff`. Every server action calls these. Fixes the four holes above in one shape. |
| 1.6 | Storage hardening | Document downloads route through `requireDocumentAccess`; log downloads to `document_access_logs`. Add Supabase Storage policies scoping the `documents` bucket path (`{firmId}/…`) so raw storage access can't bypass table rules. |
| 1.7 | Fix `getStaffForSelect` | Filter to staff roles; removes students from attendee/assignee dropdowns. |
| 1.8 | Isolation test suite | SQL-level: with firm-A JWT claims, `SELECT` on firm-B rows returns zero across all tenant tables. App-level: parent cannot fetch staff documents/conversations by UUID; student cannot mutate others' tasks; deliberately-unfiltered query returns nothing cross-firm (proves RLS bites). |

**Exit criteria:** all user-driven traffic runs under user-scoped clients; isolation suite
green; the four named holes have failing-before/passing-after tests; service-role usage
is enumerable by grep and matches the documented allowlist.

---

## 5. Phase 2 — Onboarding & identity (~3–4 days)

### Findings being fixed

- **No parent invitation exists.** `addFamilyMember` creates dead-end `pending_` placeholders
  (`src/lib/actions/families.ts:124`); claim paths only match `invited_` prefixes
  (`api/webhooks/clerk/route.ts:80`, `src/lib/auth/resolve.ts:110,127`); nothing ever creates
  a `parent_guardian` membership; an invited parent would be auto-provisioned as **owner of a
  new empty firm** (`resolve.ts:186–226`). The finished family portal is unreachable.
- Student invites gated on `manage_staff` → plain `counselor` cannot invite own students
  (`portal-invite-card.tsx`; `modules/permissions/service.ts:32–53`).
- Invitation stuck-pending bug: if the Clerk webhook claims the placeholder first, the
  `student_invitations` row never flips to `accepted` (`resolve.ts:143–151` is the only writer).
- "Student Email" on create is silently discarded when no matching user exists
  (`src/lib/actions/students.ts:51–64`).

### Work items

| # | Item | Details |
|---|------|---------|
| 2.1 | Parent portal invitations | Mirror the student invite flow for family members: `invited_` placeholder, pre-staged `firm_memberships(role='parent_guardian')`, Clerk invitation with metadata, `family_invitations` table (or generalize `student_invitations` → `portal_invitations` with a `kind`), Resend email, resend/revoke, status card on the family page. Unify placeholder prefixes (`pending_` → `invited_`) with a data migration. |
| 2.2 | Claim path for parents | Extend webhook + `resolveUserAndFirm` claim logic to parent invitations; **remove or gate firm auto-provisioning** so an invited user can never be provisioned as a new firm owner (auto-provision only when explicitly signing up as a new firm). |
| 2.3 | Counselor invite permission | New permission (e.g., `manage_clients`) granted to `counselor` for **assigned** students/families; invite UI gates on it instead of `manage_staff`. |
| 2.4 | Invitation acceptance consistency | Webhook claim path also marks the invitation `accepted`; reconcile on `resolveUserAndFirm` as backstop. |
| 2.5 | Student email fix | Either drop the field from create (invite modal already takes an email) or persist it as the prefilled invite target. No silent discard. |

**Status addendum (2026-08-13):** 2.2's "auto-provision only when explicitly
signing up as a new firm" is now literal. Firms are never created as a side
effect of authentication: an authenticated user with no membership lands on
`/welcome`, where counselors create a firm as a deliberate named action and a
client whose verified email matches an added-but-never-invited record gets a
guided "link your account to {firm}" flow into the right portal (the old
behavior made that client the owner of an empty firm). Email-match claiming
now requires a pre-staged membership — the marker every deliberate grant
(staff seed, staff invite, portal invite) already leaves. Covered by
`tests/e2e/welcome.spec.ts`.

**Exit criteria:** golden-path steps 1–2 pass E2E — counselor-role user onboards student +
two parents to their portals with zero manual DB intervention.

---

## 6. Phase 3 — Collaboration & visibility (~5–7 days)

The systemic fix for "hardcoded staff visibility," feature by feature.

### Findings being fixed

- Messaging broken end-to-end: `createConversation` hardcodes `visibility_scope:"staff"`
  (`src/lib/actions/messages.ts:32`); portal queries filter for family/student scopes →
  portal inboxes permanently empty. Participants limited to one staff member. No
  notifications, no refresh.
- `createTask` hardcodes staff visibility (`src/lib/actions/tasks.ts:28`) → counselors cannot
  assign portal-visible tasks outside workflows.
- Meetings: attendee picker is staff-only and single-select (`calendar-client.tsx:150–155`);
  edit modal silently unlinks student / nulls end time (`calendar-client.tsx:272–277`,
  `meetings.ts:109`); `summary` fetched but never rendered/editable; delete has no confirm.
- Notes: no creation UI for student/family notes anywhere; college research notes unreachable
  (blocked behind the Phase-4 fit bug); visibility column unused.
- Documents: portals download-only; no way for a family to submit a transcript.

### Work items

| # | Item | Details |
|---|------|---------|
| 3.1 | Conversations with clients | `createConversation` accepts participants (staff + student + parents from the student's family) and derives `visibility_scope` from participant roles. Portal "New conversation" for students/parents (to their counselor). Participant checks via `requireConversationParticipant` (Phase 1). Unread state via `message_reads`. |
| 3.2 | Message notifications + refresh | Emit `message/created` → Inngest sends Resend notification to offline participants (respecting visibility). Lightweight polling or Supabase Realtime on open threads. |
| 3.3 | Task visibility control | Create-task modal gains audience control (staff-only / student / family) and student/parent assignees where sensible; portal task creation for students (own tasks). `requireTaskActor` guards mutations. |
| 3.4 | Meetings with client attendees | Multi-select attendees across staff + the student + family members (schema already supports via `meeting_attendees.user_id`). Fix edit-modal default-value bugs (student link, end time). Render + edit `summary` (post-meeting notes). Delete confirmation. Portal meeting views show attendees. |
| 3.5 | General notes | "Add note" on student and family pages with visibility choice (staff-only vs shared); notes list with edit/archive. (College research notes become reachable again via Phase 4.) |
| 3.6 | Portal document upload | Students and parents can upload to their own student/family scope (category picker; same processing job). Counselor "request a document" = family-visible task with `task_type='document_request'` linking category — no new table needed for golden path. |

**Exit criteria:** golden-path steps 4–7 pass; grep for `visibility_scope: "staff"` finds
only deliberate, commented defaults.

---

## 7. Phase 4 — Profile, intake & personalization (~3–4 days)

### Findings being fixed

- Recommendation scorer and fit analysis read columns that don't exist on `student_profiles`
  (`sat_score`, `act_score`, `geographic_preferences`, `financial_aid_needed`,
  `target_school_type`) → recommendations silently de-personalized; fit analysis always
  empty (`queries.ts:1289–1407`, `1468–1587`); empty fit hides the research-note buttons.
- No write path for `testing_summary_json`, `activities_json`, `awards_json`,
  `citizenship_status`, `budget_range`, `financial_aid_interest` (action accepts some;
  form renders none). Student portal profile is read-only. No intake feature.
- "AI-powered" label on rule-based recommendations (`recommend-client.tsx:62`).

### Work items

| # | Item | Details |
|---|------|---------|
| 4.1 | Profile schema migration | Add the five columns the scorer expects (`sat_score int`, `act_score int`, `geographic_preferences jsonb`, `financial_aid_needed boolean`, `target_school_type text`) to `student_profiles`. Keep `testing_summary_json` for score history/detail. |
| 4.2 | Counselor profile editor | Full profile form on the student page: academics (existing), testing (scores + history), preferences (geography, school type, budget, aid), citizenship, activities/awards editors backed by the JSON columns. |
| 4.3 | Student/parent intake | Portal intake form (student fills academics/activities/testing; parent fills budget/aid/citizenship) writing to the same profile with staff review — the "onboarding questionnaire" step of the service. Counselor sees completion status. |
| 4.4 | Un-break fit & recommendations | With real columns, `getCollegeFitAnalysis` and `getCollegeRecommendations` work as written; fix the label ("Profile-based suggestions"), add GPA to the scorer, and surface "add to list" directly from Recommend/Discover rows (removes the navigation dead-end). |
| 4.5 | List balance nudge | Per-category counts + reach/target/safety balance indicator on the counselor list page (portals already group by category). |

**Exit criteria:** golden-path steps 3 and 8 pass; two students with different profiles get
different recommendations in tests; fit chips render.

---

## 8. Phase 5 — Application season completeness (~5–7 days)

### Findings being fixed

- **Decisions cannot be recorded**: `updateApplicationDecision` fully implemented, zero call
  sites (`src/lib/actions/applications.ts:116–147`); decision badges and the Decision
  Outcomes report permanently empty; `student_colleges.decision_result`/`deposit_status`
  never written.
- No application detail page; `deadline_at` set once at creation, never editable.
- `checklist_json` has zero usage — no per-application requirements tracking.
- `application_type` enum mismatch: `/applications/new` writes long codes, list-derived
  creation writes short codes (`applications.ts:200`); deadline anchors match only short
  codes (`workflows.ts:554,618`); kanban labels only long codes.
- Essays: default staff visibility with no control → students can never see or edit;
  no essay↔college/application link (`essays.ts:34` reads a field the modal never sends);
  no counselor↔student loop.
- LORs: workflow steps only; no recommender tracking entity.

### Work items

| # | Item | Details |
|---|------|---------|
| 5.1 | Normalize `application_type` | Migration to short codes (`ea/ed/ed2/rea/rd/rolling`) + one shared label map; both creation paths write the same enum; anchors and labels work for all apps. |
| 5.2 | Application detail page | `/applications/[id]`: editable deadline & type, stage history, linked essays, checklist (5.3), decision panel (5.4), link back to college + supplement workflow. |
| 5.3 | Requirements checklist | Use `checklist_json` with a per-round default template (transcript sent, test scores, LORs, fee, supplements, interview, FAFSA/CSS where flagged); check-off UI on the detail page; completion % on kanban cards; feeds submission-QA step. |
| 5.4 | Decision recording | Decision modal (result + date, waitlist/deferral variants) wiring the existing `updateApplicationDecision`; sync `student_colleges.decision_result`/`deposit_status`; portals + Decision Outcomes report populate. Waitlist/deferral spawns an optional follow-up task (LOCI) — lightweight, not a full pipeline. |
| 5.5 | Essay sharing & student editing | Visibility control on essays (default: shared with student); student portal editor (reuse editor component; textarea is fine for golden path) with save-creates-version; status loop (`in_review` → `revision_requested` → `approved`) as the counselor↔student feedback channel; coach review stays staff-only. |
| 5.6 | Essay↔college linking | Wire `student_college_id`/`application_id` on create/edit (modal select); essays listed on the application detail page and the supplement workflow instance. |
| 5.7 | Recommender tracking (light) | `recommenders` table (name, role, per-college status: identified/asked/accepted/submitted) surfaced on the student page; complements the existing Recommendation Letters workflow template. |

**Exit criteria:** golden-path steps 9–11 pass; an application can go create → checklist →
submit → decision entirely in-app, and the cycle is visible to the family.

---

## 9. Phase 6 — Automation, reporting & close-out (~3–5 days)

### Findings being fixed

- Only three emails ever fire (student invite, staff invite, workflow-step digest);
  `enqueueJob` has zero callers; application-deadline reminders, daily digest, and message
  notifications are handlers with no producer (`src/lib/queue/index.ts:27,50`,
  `functions.ts:55–72`).
- Workflow instances never leave `not_started`; no step-completion UI besides tasks; no
  instance detail page.
- Dashboard "Recent Activity" is dead (`createAuditEvent` has zero callers;
  `refreshReportsJob` inserts with wrong column names, `functions.ts:239–245`).
- Reports page has a stale stage color map; computed-but-unrendered stats; no family-facing
  progress view.

### Work items

| # | Item | Details |
|---|------|---------|
| 6.1 | Application deadline reminder cron | Clone the working workflow-digest pattern (`functions.ts:406–491`) for `applications.deadline_at` (7-day and 48-hour notices to assigned staff; optional family notice). Delete the orphaned `enqueueJob` bridge or wire it — no dead producers. |
| 6.2 | Workflow lifecycle polish | Set `in_progress` on first step activity, `completed` when all steps terminal (extend the nightly sweep); add step complete/skip buttons (wire the existing unused `setStudentWorkflowStepStatus`); minimal instance detail view. |
| 6.3 | Audit events that exist | Call `createAuditEvent` from the central authorization/mutation helpers for key actions (invites, decisions, document access, visibility changes); fix or delete the broken `refreshReportsJob` insert. Dashboard Recent Activity renders real events. |
| 6.4 | Family progress view | Family dashboard gains a per-child progress section: workflow progress, application stages + checklist %, upcoming deadlines/meetings — the "where does my $20K stand" screen. Printable/exportable version is a follow-on, not golden path. |
| 6.5 | Reports cleanup | Fix stale stage colors; render the already-computed per-counselor caseload; Decision Outcomes now live via 5.4. |

**Exit criteria:** golden-path step 12 (full E2E) green in CI; no registered job without a
producer; no rendered panel without a writer.

---

## 10. Phase 7 — Defect burn-down & live regression gate (~3–4 days)

Point defects found by the second-pass audit. Everything here is a bug or a violation of
the Definition of Done — fix before building anything new.

### Findings being fixed

- **The intake handoff is half-defined.** Staff assignment gates on `manage_staff`
  (`students/[id]/page.tsx:56`, `lib/actions/assignments.ts:24–42`), which only owner/admin
  hold (`modules/permissions/service.ts:33–55`). **Decision (July 2026): this is
  deliberate** — assignment requires seeing the full client roster, so it stays
  owner/admin-only, and the golden path is redefined to start from a bare assignment
  (scenario step 1). The residual defect: a plain counselor holds `manage_clients` and can
  *create* a family/student they can never assign — the new record immediately vanishes
  from their scoped roster (`getAssignedStudentIds`), a silent dead-end.
- Meeting times are parsed in the server's timezone: `parseSchedule` builds
  `new Date(date + "T" + time)` server-side (`lib/actions/meetings.ts:20`) — a counselor
  entering 2:00 PM sees a different hour after render.
- `updateMeeting` deletes and re-inserts all non-creator attendees as `pending`
  (`meetings.ts:194–207`), wiping RSVP state, and silently re-derives `visibility_scope`
  from the new attendee set — an edit can flip a family-visible meeting to staff-only.
- Student status enum has two spellings: list filter/badges use `paused`
  (`students-client.tsx:24–29`), the edit form writes `inactive`
  (`edit-student-form.tsx:32–37`) — an "inactive" student vanishes from the Paused filter
  and renders an unknown gray badge. (Rule-4 violation.)
- `archiveFamily`/`archiveStudent` are fully implemented with zero callers
  (`families.ts:161`, `students.ts:153`); the edit form's `status="archived"` doesn't set
  `archived_at`, so "archived" students stay in the roster. (Rule-1 violation.)
- `updateApplicationStage` accepts any string, and the kanban dropdown can set
  "decision received" without a decision (`applications.ts:134–174`) — desyncs from the
  Record Decision flow and `student_colleges`.
- The same essay status renders different colors to staff and student — three hand-copied
  badge maps (`essays-client.tsx:35`, `essay-editor-client.tsx:77`,
  `portal-essay-editor.tsx:34`); the two editors also enforce different word limits
  (`word_count_target` vs `word_count_limit ?? target`, `essay-editor-client.tsx:234` vs
  `portal-essay-editor.tsx:75`).
- `addFamilyMember` never demotes an existing primary contact (`families.ts:144–150`) —
  multiple "Primary" badges possible (contrast `assignments.ts:77–85`, which demotes).
- Add-to-list category select silently defaults to "Safety" (first option, no placeholder
  — `components/colleges/add-to-list-button.tsx:106`), so recommended reaches get filed
  as safeties. (Rule-3 in spirit: an implicit default where an explicit decision belongs.)
- Meeting tables labeled "Date & Time" render date only (`students/[id]/page.tsx:398,418`,
  `families/[id]/page.tsx:242`).
- Essay editors have no `beforeunload` guard (staff computes `hasUnsaved` but never blocks
  navigation; the portal editor doesn't track unsaved state at all) — closing the tab
  silently drops work.

### Work items

| # | Item | Details |
|---|------|---------|
| 7.1 | Intake handoff alignment | Assignment stays owner/admin-only (`manage_staff`) — documented as deliberate. Family/student *creation* becomes an owner/admin intake action to match (create + assign is one handoff); creation UI hides for plain counselors. `manage_clients` continues to cover managing and inviting **already-assigned** clients. Golden-path E2E step 1 rewritten to the bare-assignment start. |
| 7.2 | Meeting timezone correctness | Build the ISO timestamp client-side (hidden field from the browser) or submit the UTC offset with the form; `parseSchedule` stops guessing. Unit-test the conversion. |
| 7.3 | Meeting edit preserves state | Diff the attendee list — keep RSVP rows for unchanged attendees; show the derived audience in the modal before save so a visibility flip is never silent. |
| 7.4 | Student status single source | `src/lib/constants/students.ts` with one vocabulary (`active/paused/graduated/archived`); data migration remaps `inactive` → `paused`; every filter, form, and badge imports the shared map. |
| 7.5 | Archive wiring | Archive/unarchive get UI (family + student edit forms) and set `archived_at`; the misleading `status="archived"` option either sets it too or is removed. |
| 7.6 | Application stage guardrails | Validate stage against the shared enum; remove "decision received" from the kanban dropdown — the decision modal is the only writer of that state. |
| 7.7 | Shared essay status map | One constants map (labels + badge variants) imported by the staff list, staff editor, and portal editor; one word-limit resolution rule used by both editors. |
| 7.8 | Single primary contact | Demote the existing primary when adding/marking a new one (mirror `assignments.ts:77–85`); allow changing primary from the family page. |
| 7.9 | Small-defect batch | `formatDateTime` on meeting tables; add-to-list category gets a required placeholder (no silent Safety); `beforeunload` unsaved guard on both essay editors. |
| 7.10 | Flip the golden-path E2E live | Clerk test-auth plumbing (dev-instance test users + `E2E_BASE_URL` in CI); remove all 12 `fixme`s. This is the regression gate for Phases 8–10 — land it first or in parallel. |

**Exit criteria:** every defect above has a failing-before/passing-after test where
testable; golden-path E2E runs green in CI with no `fixme` left; enum grep finds one
spelling per domain.

**Status (July 2026):** 7.1–7.9 implemented (migration 00021 pending live apply).
7.10 implemented: all 12 `fixme`s replaced with live serial steps driven through
Clerk dev-instance test auth (@clerk/testing + Backend-API-provisioned personas);
the suite self-skips without Clerk keys, and CI's `e2e` job (local Supabase stack +
built app + Inngest dev server) activates once the `E2E_ENABLED` repo variable and
the E2E secrets are configured — setup runbook in `docs/E2E.md`.

**7.10 is DONE — the golden-path gate went green end-to-end (all 12 steps) on
2026-08-13** (PR #17), after a walk of the never-executed path that surfaced and
fixed one defect class per step. Recorded here because the classes matter more
than the instances:

- **The stale-write wedge.** Next.js (16.1.6 through 16.3.0) intermittently
  never finishes streaming a revalidate-current-page action's response tree —
  random per-request, only under the full Clerk+Supabase stack, app code
  proven innocent by instrumentation (re-renders complete in <80ms).
  Mitigation: `useWriteRefresh` (`src/lib/hooks/use-write-refresh.ts`) —
  after a write action resolves, dispatch `router.refresh()` outside the
  transition instead of trusting the action response to deliver the tree.
  Use it on every write-then-see surface; worth an upstream report.
- **Never reload or navigate into an in-flight server action** (in tests or
  app code) — it aborts the POST and destroys the write. The old step-3
  `reload()` work-around *caused* the intermittent failures it papered over.
  Wait for the deterministic success signal (modal close) or the action
  response itself.
- **Rule-2 revalidation gaps**: actions written for staff surfaces never
  revalidated the portal paths that render the same data — `updateTaskStatus`
  didn't even revalidate the portal page the student calls it from. Check
  every action's revalidatePath list against all three personas' surfaces.
- **Captured-object modals** never repaint: store the id, derive the object
  from current props (calendar detail modal).
- **Modal overflow**: the shared Modal now scrolls; a fixed centered overlay
  clipped tall forms with the submit button unreachable at 1280×720.
- **Clerk clock skew**: middleware sets `clockSkewInMs: 60_000` — the 5s
  default intermittently rejected just-minted session tokens (one-request
  307 blips on RSC fetches, which cannot handshake).

---

## 11. Phase 8 — Daily-driver UX (~5–7 days)

The gap between "wired" and "worked from": the shell must pull the counselor toward
waiting work, and every list must survive 10–15 students × a full application season.

### Findings being fixed

- No loading/error affordances anywhere: zero `loading.tsx`/`error.tsx`/`not-found.tsx`,
  no skeletons/Suspense — every navigation freezes until data resolves; a thrown query
  shows the raw framework error page.
- Nothing signals waiting work: no unread badge on Messages nav (`layout/sidebar.tsx:22`),
  stat cards aren't links (`cards/stat-card.tsx`), Recent Activity rows don't link,
  "Due Today"/"Overdue" are bare counts with no agenda list, no global search in the shell.
- Lists don't scale: no pagination or sorting anywhere (`tables/data-table.tsx:38–51`;
  `getStudents`/`getFamilies` fetch the whole firm); list searches fire un-debounced
  `router.push` per keystroke (families/students/documents).
- Applications board has no student/round/due filter (`applications-client.tsx:102–119`);
  "View application" from the college list dumps to the unfiltered board instead of the
  record (`student-college-list-client.tsx:1333–1337`); decisions never appear on the
  student's own college list.
- `createApplicationFromList` yields deadline-less applications (`applications.ts:425–439`);
  no round→deadline anchoring exists — 100+ hand-typed dates per season at caseload scale.
- Checklist toggles are one blocking server round-trip each
  (`application-detail-client.tsx:123–128`).
- Client-lifecycle dead-ends: family members can't be edited or removed; active portal
  accounts can't be deactivated (`member-portal-actions.tsx:44–46`); no "Add student" on
  the family page; the student page doesn't link back to its family
  (`students/[id]/page.tsx:343–350`).
- New-conversation modal: the Type selector is decorative (visibility actually derives
  from participants, `messages.ts:111–115`), and unclaimed members vanish from the picker
  with no explanation.
- Calendar "+N more" overflow is a dead span (`calendar-client.tsx:611–615`); the month
  grid is the only view.

### Work items

| # | Item | Details |
|---|------|---------|
| 8.1 | Route scaffolding | `loading.tsx` (skeletons), `error.tsx`, `not-found.tsx` for the dashboard and both portals; `Skeleton` primitive (Phase 9 reuses it). |
| 8.2 | Waiting-work signals | Unread-message badge on the nav in all three shells; stat cards deep-link to pre-filtered views; Recent Activity rows link to their entities. |
| 8.3 | Today agenda | Dashboard "Today" panel: due/overdue tasks, meetings, and application deadlines as actionable linked lists — the morning screen, replacing bare counts. |
| 8.4 | Global quick-find | Header search (cmd-K) across students and families to start; jump to any record from anywhere. |
| 8.5 | Table foundations | `DataTable` grows sorting + pagination + numeric alignment; adopt on students/families/documents/essays/tasks; a shared debounced-search hook replaces per-keystroke navigation. |
| 8.6 | Applications board at scale | Student / round / due-soon filters + sort; college-list rows deep-link to `/applications/[id]`; board "Add Application" can pre-fill from a college-list entry. |
| 8.7 | Round→deadline anchoring | Default deadline per round (firm-level defaults now; per-college catalog dates later); `createApplicationFromList` and `/applications/new` auto-populate `deadline_at` (editable). |
| 8.8 | Decisions visible | Decision-result badges on the per-student college list (data already loaded); the stage badge stops masking the outcome. |
| 8.9 | Client lifecycle controls | Edit/remove family members; deactivate a portal account (membership revoke + audit event); "Add student" on the family page (household pre-linked); student→family backlink. |
| 8.10 | Interaction cost | Optimistic checklist toggles (batched write); new-conversation modal drops the decorative Type field, makes the audience preview prominent, and explains uninvited members ("invite to portal to message"). |
| 8.11 | Calendar quick wins | Agenda (list) view alongside the month grid; "+N more" opens the day's meetings. Full week/day views are Phase 10. |

**Exit criteria:** the counselor's day loop (open app → see agenda + unread → act) has no
dead ends; all lists paginate and sort; the golden-path E2E spec extends to board filters
and decision badges.

**Status (July 2026):** 8.1–8.11 implemented.

---

## 12. Phase 9 — Design system, brand & responsive shell (~5–7 days)

From the design audit: the primitive layer exists and is ~60% adopted; the gap is feedback
primitives, token completeness, brand identity, and a responsive shell. Mostly mechanical
and parallelizable with Phase 8 once 8.1 lands.

### Findings being fixed

- No brand identity: stock Tailwind blue as `primary`, default system font, no favicon,
  no logo asset, bare Clerk auth pages; firm branding (`branding_logo_url`, primary color)
  is configurable in Settings but never rendered in any shell.
- Feedback is native-browser: 10 `confirm()` + 3 `alert()` call sites; no toast; the same
  red error banner copy-pasted 37 times across 28 files; two competing button-pending
  idioms (spinner vs "Saving…" text swap).
- Tokens bypassed: 111 raw `red/green/blue/…` usages across 35 files; three competing
  status-color systems (kanban columns vs reports dots vs calendar chips); `success/
  warning/danger` scales define only 3 stops, which is what forces the raw colors.
- Mobile hard-broken: all four layouts hardcode `fixed w-64` + `ml-64` with no responsive
  handling — and parents open portal invites on phones.
- 29 duplicated inline SVG icons across the three sidebar files; text glyphs (`✕`, `⚠`)
  used as icons; 22 unstyled native checkbox/radio/date inputs; ~8 hand-rolled tables
  beside `DataTable`; `rounded-md`/`rounded-lg` and `gray-500`/`gray-600` drift; two
  different StatCard implementations (home vs Reports).
- Accessibility: 7 aria-labels app-wide, missing focus rings on ad-hoc buttons,
  color-only status signaling.

### Work items

| # | Item | Details |
|---|------|---------|
| 9.1 | Brand pass | `next/font` typeface, a real brand hue for `primary`, favicon + logo assets, branded auth pages (logo + product frame around the Clerk widget), consistent landing → auth → app identity. |
| 9.2 | White-labeling renders | Firm `branding_logo_url` + primary color applied in the dashboard and portal shells (CSS-variable override) — the configured feature becomes visible. |
| 9.3 | Feedback primitives | `Alert` (replaces the 37 banners), `Toast` (mutation feedback), `ConfirmDialog` (replaces every `confirm()`/`alert()`). |
| 9.4 | Token completion & migration | Full `-50…-900` scales for `success/warning/danger`; migrate the 111 raw color usages; one status-color system shared by kanban, reports, and calendar. Consider a lint rule banning raw status colors. |
| 9.5 | Responsive shell | Collapsible sidebar + hamburger across all four layouts; portals verified at 375px width. |
| 9.6 | Icons & nav | One shared icon set (single `icons.tsx` or lucide-react); config-driven sidebar shared by the three shells; nav grouped (Clients / Admissions / Operations / Admin) so 14 flat items become scannable. |
| 9.7 | Form control kit | Styled `Checkbox`/`Radio`/`DatePicker`; `Button loading` becomes the one pending idiom; `FormField` required-marker convention everywhere. |
| 9.8 | Consistency sweep | Hand-rolled tables onto `DataTable`; radius and gray-tone normalization; one `StatCard`. |
| 9.9 | Accessibility pass | aria-labels on all icon-only buttons; `focus-visible` on ad-hoc buttons; text/icon redundancy wherever color encodes status. |

**Exit criteria:** zero native `confirm`/`alert`; zero raw status colors (grep clean);
the app is usable on a phone; automated a11y checks (axe) pass on golden-path pages.

**Status (July 2026):** 9.1–9.9 implemented (axe suite in `tests/e2e/a11y.spec.ts`,
active alongside the golden-path E2E once Clerk test keys are configured).

---

## 13. Phase 10 — Elite-service features (~18–24 days, priority-ordered)

The features that justify a $15–25K engagement, ordered by fee-justifying value. The
former deferred backlog is folded in here (each item notes what it absorbs); what remains
deferred is §18. Items are independent — ship top-down, stop anywhere.

### Work items

| # | Item | Details |
|---|------|---------|
| 10.1 | Service agreement e-signature | Onboarding gains a two-party engagement-letter signature: firm-branded agreement template, sent to the family during onboarding, signed by **both** parties (firm signer + parent/guardian). Legitimacy is the requirement — ESIGN/UETA-grade evidence: consent to transact electronically, clear intent-to-sign action, document hash, signer identity/timestamp/IP audit trail, immutable signed PDF stored in Documents (family-visible) with copies emailed to both parties. Prefer a provider integration (e.g. Dropbox Sign / SignWell / Documenso API) for evidentiary strength over a home-rolled click-wrap; a firm setting can gate portal invitations on a signed agreement. Extends golden-path E2E step 2. *(un-defers "contracts" from the billing backlog line; retainers/invoicing stay deferred)* |
| 10.2 | Family progress report deliverable | Point-in-time printable/PDF per-student progress report (extends the Phase-6 family dashboard and the college-list print-route pattern); Reports page gains date-range/class-year/counselor scoping, CSV export, and a per-student decision-outcome roster ("where everyone stands"). *(absorbs backlog: printable/exportable family progress reports)* |
| 10.3 | Essay coaching loop | Counselor feedback visible in the portal (per-version comments), then inline comments anchored to text spans; per-college supplement prompt bank with bulk essay creation; autosave. Rich-text editor stays optional/last. *(absorbs backlog: prompt bank, inline commenting, rich-text editor)* |
| 10.4 | Notification system | Per-user notification preferences + firm defaults (`communication_preferences_json`); digest mode replacing the per-message email blast; meeting reminder emails; weekly family digest; in-app notification feed (bell) fed by the same events. *(absorbs backlog: meeting reminder emails, weekly family digest, part of firm-settings depth)* |
| 10.5 | Document lifecycle | First-class document requests (request → pending → fulfilled, with portal prompts + reminders — replaces the Phase-3 task-based stopgap); re-upload versioning (the dead `document_versions` path gets a writer + history UI); attachments on messages. *(absorbs backlog: dedicated document-request entity)* |
| 10.6 | Aid & testing | Scholarship/aid award tracking per application (amount, merit vs need) with net-cost comparison across acceptances; testing plan (planned SAT/ACT sittings + registration deadlines, building on `testing_summary_json`). |
| 10.7 | Calendar depth | Week/day views; read-only ICS feed per counselor (subscribe-only external calendar sync first). *(absorbs backlog: external calendar sync)* |
| 10.8 | Recommendation & automation depth | Reach/target/likely classification in the recommender (acceptance rate × student scores) with a cross-student list-balance report; default workflow auto-assignment on intake (firm setting); bulk operations (apply a workflow to a cohort, bulk task assignment). *(absorbs backlog: default workflow auto-assignment on intake)* |
| 10.9 | Engagement tracking (light) | Interview tracking and campus-visit/demonstrated-interest log on the student-college row — schema-light, optional. *(absorbs backlog: interview prep/tracking, campus visits & demonstrated interest)* |

**Exit criteria:** each item ships with the full Definition of Done (all three personas,
E2E extension, no half-wiring); 10.1–10.5 land before anything below them.

**Status (July 2026):** 10.1–10.9 implemented (migrations 00023–00030). 10.1 ships a
native ESIGN-grade signing flow isolated in `src/lib/agreements/` (consent, intent,
hash, audit trail, immutable PDF) rather than a provider integration — provider
credentials can't be provisioned autonomously; the module boundary keeps a later
Dropbox Sign/Documenso swap contained.

---

## 14. Phase 11 — Production hardening & gap-fills (~1 week)

The gap between "feature-complete" and "safe to run at a real firm's scale." Small and
mostly mechanical; unblocks a launch that enforces RLS and survives a full caseload. Lands
before any revenue or product work — no billing or new features on an un-hardened, un-
enforced deployment.

### Findings being fixed

- List queries fetch whole-firm data and paginate client-side (`getStudents`,
  `getFamilies`, `getDocuments`, `getConversations`) — correct at 10–15 students/counselor,
  a ceiling past a few hundred.
- 10.5 shipped document-request portal prompts + creation-time notifications but no reminder
  for requests still open past `due_at`.
- Quick-find (cmd-K) covers only students and families.
- Net-cost comparison (10.6) falls back to out-of-state sticker tuition when no award-letter
  COA is entered — overstates in-state publics.
- The ICS feed (10.7) is per-counselor token only; admins can't disable feeds firm-wide.
- `SUPABASE_USER_SCOPED_DB` enforcement has never been exercised end-to-end in a deployed
  environment; crons (digests, reminders, nightly sweep) have never been verified firing in
  prod (Phase-5/6 automation rule).

### Work items

| # | Item | Details |
|---|------|---------|
| 11.1 | Server-side pagination | Move offset/limit + total count into `getStudents`/`getFamilies`/`getDocuments`/`getConversations`; the shared `DataTable` consumes server pages. Holds at 300+ students. |
| 11.2 | Document-request reminders | Cron nag for requests open past `due_at`, reusing the 10.4 notification + email-digest paths. Completes 10.5's "prompts **+ reminders**". |
| 11.3 | Quick-find expansion | Extend cmd-K to colleges, documents, and conversations. |
| 11.4 | Aid cost-basis refinement | Add a student-state vs. college-state signal so in-state publics use in-state tuition when no COA is recorded. |
| 11.5 | ICS feed firm control | Admin setting to disable calendar feeds firm-wide, above the per-counselor token. |
| 11.6 | RLS enforcement cutover | Exercise the user-scoped client path end-to-end, flip `SUPABASE_USER_SCOPED_DB=true` in a staging pass with the isolation suite green, verify crons fire in a deployed environment. |

**Exit criteria:** lists paginate server-side and hold at 300+ students; every promised
reminder/automation fires in a deployed environment; RLS enforcement on with the isolation
suite green against the user-scoped client.

**Status:** 11.1–11.6 complete. 11.1–11.5 implemented July 2026 (migration 00031).
**11.6 landed 2026-08-12: RLS enforcement is ON in production.**

### 11.6 — what the cutover actually found

The cutover was recorded as "code-complete, operator steps remain." Executing it
surfaced five defects, every one of which was correct in code, green in CI, and
broken in the deployed environment. They are recorded here because the pattern —
not the individual bugs — is the thing to avoid repeating.

- **The crons had never fired and could not.** `isPublicRoute`
  (`src/middleware.ts`) omitted `/api/inngest`, so production answered
  `307 → /sign-in`: Inngest Cloud could neither sync the app nor invoke it. The
  same gap made the 10.7 ICS feed unreachable, since an external calendar app
  holds no Clerk session. Both routes are now Clerk-public and authenticate
  themselves (see `docs/SECURITY.md`, "Routes not gated by Clerk").
  **`INNGEST_SIGNING_KEY` is now load-bearing, and `INNGEST_DEV` must never be
  set on a deployment** — it disables signature validation outright.
- **`resolveUserAndFirm()` did not match `public.firm_id()`.** The helper
  resolves the oldest active membership; the resolver selected one with no
  `ORDER BY`, and the ICS route used an unfiltered `maybeSingle()` (which errors
  on >1 row, so a multi-membership user got a silent 404). Under enforcement the
  app context and RLS could resolve to different firms, returning zero rows
  everywhere. Confirmed live before the fix. All three call sites now share one
  rule.
- **No migration created the storage buckets** — only the E2E seed did. The
  production project had none, so every document upload failed there while
  working locally. Migration 00032 creates `documents`.
- **The runbook prescribed something impossible.** "Prove isolation against the
  deployed DB" pointed at `supabase/tests/isolation.sql`, which asserts against
  the two-firm personas in `seed/test-fixtures.sql` — rows a real deployment
  does not have and must never be seeded with. `supabase/tests/preflight-rls.sql`
  is the deployment-side counterpart: same enforced path, the database's own
  users, writes nothing. **Run it before any cutover.**
- **The golden-path E2E gate reported green while skipping.** Absent keys made it
  self-skip, which is indistinguishable from passing — how it stayed dormant
  through Phases 8–11. CI's `e2e` job now sets `E2E_REQUIRE_LIVE=true` so a
  missing secret fails red.

**Verification (2026-08-12).** Enforcement was confirmed from Supabase edge logs,
not from the UI: `request.sb.jwt.authorization.payload.role` = `authenticated`
with issuer `https://clerk.counselworks.io`. A silent fallback to the service-role
client renders an app that looks completely healthy, so **the UI cannot tell you
whether RLS is on** — check the logs. A residual fraction of `service_role` calls
is expected and correct (`resolveUserAndFirm` bootstraps identity on every
request, plus storage signing and Inngest). All three personas were exercised for
reads and writes with zero denials, including a `parent_guardian` inserting into
a family-scoped conversation, which then drove `message/created` → Inngest →
notification row.

**Not done:** 7.10's E2E secrets (§10). Clerk moved to a production instance on
2026-08-12, which frees the old dev instance to be the dedicated E2E instance
that `docs/E2E.md` calls for.

---

## 15. Phase 12 — Revenue capture: billing & invoicing (~2–3 weeks)

Turns the signed engagement letter into money — the direct continuation of 10.1. The
dormant billing schema is platform-SaaS billing and is reworked into firm→family engagement
billing. The payment provider (Stripe) is isolated like the signature provider so it stays
swappable. Full Definition of Done across all three personas.

### Work items

| # | Item | Details |
|---|------|---------|
| 12.1 | Engagement billing schema | Rework/replace the dormant SaaS-billing tables into engagement fee + retainer + installment schedule tied to the signed `service_agreement`. New tenant tables ship with `firm_id` + RLS + isolation test. |
| 12.2 | Fee terms at signing | Capture retainer amount + payment schedule on the agreement (10.1) so the signed contract and the invoice plan agree. |
| 12.3 | Invoice generation | Per-family, per-installment invoices; reuse the signed-PDF + report-print patterns; immutable PDF archived in Documents (family-visible). |
| 12.4 | Payment collection | Stripe isolated in `src/lib/payments/` (mirrors `src/lib/agreements/`); webhook → payment record; service-role webhook call site documented in `docs/SECURITY.md`. |
| 12.5 | Family payment surface | Portal balance, invoice list, pay action; receipts emailed to both parties. |
| 12.6 | Staff AR view | Who owes what + aging on Reports (reuses the roster/scoping pattern); overdue-invoice reminders via the notification system. |
| 12.7 | Sign & pay without a portal account | Secure per-agreement signing link (48-hex token, `/sign/<token>`, Clerk-exempt) so a household reviews, signs, and pays invoices with no login; firms invite to the portal whenever they choose (or never). Emails (signature request, invoices issued, overdue reminders, receipts) link there. Staff copy/resend (rotates) the link; void revokes it. |

**Exit criteria:** a family signs → is invoiced → pays → both parties see it, end to end;
DoD across all three personas; golden-path E2E extends through invoice + payment; no
service-role call site outside the allowlist.

### Status — complete (2026-09-05)

| # | Shipped as | Where |
|---|------------|-------|
| 12.1 | Migration 00035 drops the dormant SaaS-billing tables (00002/00003) and adds `agreement_installments` (firm_id + RLS + isolation coverage); fee columns on `service_agreements` with a coherence CHECK. | PR #21 |
| 12.2 | Send-agreement form captures total fee, retainer, installment count/frequency/first due date; the pure schedule builder renders the same plan into the body snapshot and the installment rows, so the signed text and the invoice plan cannot disagree. | PR #21, `src/lib/agreements/schedule.ts` |
| 12.3 | Migration 00036: `invoices` (one per installment, per-firm sequential `INV-nnnn`, UNIQUE on installment for idempotency). Generated inline on countersign; immutable PDF archived family-visible in Documents; staff remediation button for partial runs. | PR #22, `src/lib/billing/` |
| 12.4 | Migrations 00037/00038: firm Stripe Connect account on `firm_settings`; `payments` rows written only by the signature-verified webhook (service-role call site allowlisted in `docs/SECURITY.md`). Stripe isolated in `src/lib/payments/` mirroring `src/lib/agreements/`. Direct charges — the firm is the merchant of record. | PRs #23–#24 |
| 12.5 | Portal invoice list with balance due / overdue, Pay → Stripe Checkout on the firm's account, honest "submitted" banner until the webhook flips the invoice; receipts emailed to payer and firm. | PR #24, `src/components/billing/` |
| 12.6 | Reports "Accounts Receivable": per-household open/overdue balance, aging buckets (current, 1–30, 31–60, 61–90, 90+), paid-to-date, CSV export; roster scoping + counselor/class-year filters. Daily `invoice-overdue-reminders` cron (day 1, weekly to 30, then every 30 days): household in-app + email, assigned staff in-app. | this phase, `src/lib/billing/aging.ts` |
| 12.8 | **Post-plan (2026-09-08): partial payments, credits, void.** Migration 00042 turns each invoice into a ledger: `payments` loses its one-per-invoice UNIQUE and gains a method (card / check / cash / bank transfer / other), reference, and recorder; new `invoice_credits` (firm_id + RLS member-read / staff-write, isolation coverage); `invoices` caches `paid_cents` / `credited_cents` (CHECK: never above the amount) plus void reason/actor, and `settle_invoice()` recomputes the cache from the ledgers and flips open → paid at zero balance (SECURITY INVOKER — RLS still governs). Balance = amount − paid − credited everywhere (`invoiceBalanceCents`); "Partially paid" and "Overdue" are derived display statuses, never stored. Parents: **Pay** charges the remaining balance in one step, **Pay part** takes an amount (≥ $25) to Stripe Checkout, and the webhook verifies the stamped amount fits the balance before recording; the secure link gets the same. Owners/admins (`manage_billing`) on the family Billing page: **Record payment** (offline money, any amount ≤ balance, with method/date/reference), **Credit** (write-down with a reason), **Void** (only while nothing has been paid — paid invoices are credited, never erased). Every row shows paid / credited / balance and an expandable history; void rows stay listed marked Void with their reason on every surface, portals included. Receipts and adjustment emails go to the household (the secure link when it exists); overdue reminders nag for the balance, not the face value; AR reads balances. Card refunds through Stripe remain out of scope (a firm that refunds out-of-band records nothing here). Golden-path step 4b covers credit, check, void, the partial online payment, the parent view, the student's absence of billing, and AR. | this session, `src/lib/billing/{aging,invoices,notify}.ts`, `src/components/billing/` |
| 12.7 | Migration 00039 (`signing_token`, `signing_recipient_user_id` on `service_agreements`); public `/sign/[token]` page; token-authorized sign/pay actions sharing the portal's `recordAgreementSignature` core (`src/lib/agreements/sign.ts`); signatures/payments record the recipient's existing (placeholder) user id, so they follow the parent into the portal if invited later. New invoices-issued email. Sending now requires a parent/guardian on the family (no silent unaddressed agreements). | this phase, `src/lib/agreements/{links,sign,signing-link}.ts` |

Persona check: counselors see fee terms, invoices and payment state on the family page
and AR aging on Reports; parents see balance, invoices, Pay, receipts and overdue
reminders — from the secure link with no account, and identically in the portal once
invited; **students see no billing surface at all** — a deliberate decision (minors'
portals carry no family financials), enforced in `getPortalInvoices` / the AR query by
role, not by an empty state. Void, credits, and partial/manual payments arrived
post-plan as 12.8 above; card refunds stay deferred (§18).

Operator check before real money moves: confirm the Vercel env holds live-mode Stripe
keys + a live webhook secret (CI runs the test-mode sandbox; the deployed mode was not
verified from the codebase).

---

## 16. Phase 13 — Product depth (~2–3 weeks)

The counseling features that sharpen the sales pitch and daily usefulness, drawn from the
remaining deferred backlog. Independent items — ship top-down, stop anywhere.

### Work items

| # | Item | Details |
|---|------|---------|
| 13.0 | Student workspace | Per-student sub-pages under one header + sub-navigation (Overview, Profile, Colleges, Applications, Essays, Tasks, Documents, Meetings, Family & Billing) and a class-year student rail beside them — the rail (search + Add student) is the way to find and switch students, on the roster and inside a student alike, so a counselor works one student end to end without bouncing through the firm-wide lists. Both the main sidebar and the rail collapse (remembered per browser) to save width and to keep the rest of the roster off a shared screen. Sub-pages reuse the global list components pinned to the student (no parallel implementations). Billing stays on the family; the student's Family & Billing page is read-only with links. Families get the same treatment: a household rail (alphabetical — a family has no class year of its own; search + Add family, collapsible) and a family workspace with Overview (members, students, contact, notes), Billing (agreement + invoices), Tasks, Documents, and Meetings sub-pages, sharing the rail/switcher/meeting-list components with the student workspace. |
| 13.1 | Meeting self-booking | **Shipped.** Each staff member publishes weekly windows (wall-clock in their own IANA zone) and rules (slot length, minimum notice, horizon, default location) from Settings → Booking Availability. Parents open Book a Meeting in the family portal, choose a child and one of that child's assigned counselors who has published availability, and pick from open slots computed server-side (windows minus the counselor's existing meetings, `src/lib/booking/slots.ts`) and rendered in the parent's browser zone. Booking re-verifies the slot server-side and writes an ordinary family-visible meeting (`booking_source = 'portal'`, migration 00040 admits exactly that shape under RLS) with counselor + parent attendees (and the student when they hold a portal account), an audit event, an in-app notification and email to the counselor, and a confirmation email to the parent. The meeting then rides the existing calendar, ICS feed, reminder cron, and portal dashboards; the calendar detail and workspace meeting lists mark it "Booked by family". Parents cannot edit or delete meetings — rescheduling goes through the counselor. Golden-path step 6b covers it. |
| 13.2 | Scattergrams / historical outcomes | **Shipped.** Every college detail page (`/college-planning/[id]#admissions-history`) carries the firm's own decision history: one mark per decided application, test score (SAT scale; an ACT-only student is concorded with the official 2018 table and the tooltip says so) × GPA (unweighted, else weighted and labeled), outcome encoded twice — status color and shape — with a fixed legend, per-mark hover tooltip, class-year filter, and a table view; decisions missing a score or GPA are counted, not dropped. No schema: the source is the 10.2 decision roster (`applications.decision_result` + `students` GPA + `student_profiles` scores, `src/lib/colleges/scattergram.ts`), and the Reports roster links each college name to its scattergram. Staff see the whole firm's points (the history that compounds each season) but a student's name only where they may access that student. Students and parents get the same chart, collapsed under "Admission history at this college" on each college card, anonymized (no ids, names, or class years, order re-keyed by score) with a "You" marker for their own student — and only once the college holds at least 3 recorded decisions, a deliberate privacy floor below which the card says so instead. Golden-path step 13b covers the named staff point, the roster link, and the portal gate. |
| 13.3 | Recurring tasks | **Shipped.** Staff save a recurring task template from Tasks → New recurring task (also inside the student and family workspaces, pinned to the student/household): title, description, priority, type, weekly-on-a-weekday or monthly-on-a-day (1–28), start date, assignee (default: the student's primary counselor, then the template author), related student, and the same audience control as a one-off task (staff / student / student + family; portal-visible templates require a student). `recurring_task_templates` (migration 00041) is staff-only under RLS; the materializer (`src/lib/tasks/materialize-recurring.ts`) turns each due occurrence into an ordinary `tasks` row in the shape the workflow task-sync writes — plus `recurring_template_id` / `occurrence_on`, whose partial unique index makes every re-run a no-op — due at 09:00 firm-local on the occurrence date (`firms.timezone`). Two callers: the create / resume / edit actions run it for that template immediately (the first occurrence exists the moment the counselor saves), and the `recurring-tasks-materialize` Inngest cron (every six hours) runs it for every firm, resuming from each template's `last_materialized_on` and never catching up more than eight weeks after a pause. Generated tasks carry a Recurring badge on the staff task table and flow through the existing student and family task pages by visibility; templates never reach the portals. Templates can be edited (every field defaulted from the row), paused / resumed, and archived; audit events record each change. Golden-path step 8b covers it. |
| 13.4 | CSV bulk import | **Shipped.** Students roster / Families roster → Import CSV (owner/admin only, the 7.1 intake gate) at `/students/import`: one row per student with household, optional school/address, one parent (name + email + relationship), and the email of the staff member to assign; downloadable template; spreadsheet-friendly header aliases. Preview is a server-side dry run (`previewClientImport`) that plans every row against the firm — Create / Existing / Already exists / Assign / Unknown staff — and lists per-row validation errors; Import (`runClientImport`) re-parses and re-plans the same file, refuses while any row is invalid, then creates households, students (through the shared `provisionStudent`, so profile + default workflow match the form), parent placeholders (same `invited_` users addFamilyMember creates; first parent becomes primary contact), and counselor assignments, and records one audit event. Idempotent: households match by name, students by household + name + class year, parents by email, assignments by student + staff — re-importing creates nothing. Golden-path step 1b covers preview, import, and the idempotent re-run. |

**Exit criteria:** each item ships full DoD; import is idempotent and validated;
self-booking respects visibility + timezone rules; golden-path E2E covers a self-booked
meeting.

---

## 17. Sequencing & dependencies

```
Phase 0 ──► Phase 1 ──► Phase 2 ──► Phase 3 ──► Phase 5 ──► Phase 6     (complete)
   (CI)      (security)  (identity)  (collab)     (apps/essays)
                              └────► Phase 4 (profile/intake — parallel with 3)

Phase 7 ──► Phase 8 ──► Phase 10 ──► Phase 11                            (complete)
(defects +      └────► Phase 9 (design system)      (prod-ready; RLS enforced
 live E2E)                                           in prod 2026-08-12)

Phase 12 ──► Phase 13
(billing)     (self-book, scattergrams, recurring, import)
```

- Phase 1 before everything: later phases add/modify queries; they should be written once,
  against user-scoped clients and the authz module.
- Phase 4 is independent of Phase 3 and can run in parallel with it.
- Phase 7 first among the new work: it is small, removes known-wrong behavior, and flips
  the golden-path E2E live (7.10) so every later phase has a regression gate.
- Phase 9 parallels Phase 8 once 8.1 lands (shared `Skeleton` primitive); the two phases
  touch mostly disjoint files.
- Phase 10 items are independent and priority-ordered; ship top-down, stop anywhere.
- Phase 11 precedes revenue/product work: no billing or new features on an un-hardened,
  un-enforced deployment. Phases 12 and 13 are independent; 12 leads (value capture).
- The E2E golden-path spec grows with each phase and remains the regression gate.

**Rough totals:** Phases 0–6: 25–37 engineer-days (complete). Phases 7–10: 31–42
engineer-days (complete). Phase 11: complete. Phases 12–13: ~4–6 engineer-weeks,
independent of each other; 12 leads.

## 18. Explicitly deferred (post-Phase-13 backlog)

The former backlog is distributed into Phases 10–13 (each item there notes what it
absorbs). Still deferred — genuinely out of scope for now:

- Card refunds through Stripe (void, credits, manual and partial payments shipped
  post-plan as 12.8; refunding a card charge still needs the Stripe refund API plus
  `charge.refunded` reconciliation and a negative ledger entry)
- Real-time messaging transport (WebSocket/Supabase Realtime — polling stays until it hurts)
- `enabled_modules_json` firm module toggles


## Workflow improvement follow-up — September 8, 2026

Phase A ownership, portal completion authorization, unresolved task publication controls, and dashboard accuracy are implemented locally; see [the implementation record and remaining acceptance blockers](WORKFLOW_IMPROVEMENT_PLAN.md#phase-a-implementation-record--september-8-2026). Migration 00043 must be verified in a disposable database. Type-check/lint and 220 unit tests passed; all 20 golden-path tests skipped without Clerk test credentials. No live acceptance or production release is claimed. Next: finish Phase A acceptance, then Phase B task detail/navigation.

Follow-up: Phase B task detail/navigation, typed links to existing work, private-resource access checks, owner/waiting groups, and unsent contextual messaging are implemented locally; see [Phase B's record](WORKFLOW_IMPROVEMENT_PLAN.md#phase-b-implementation-record--september-8-2026-follow-up). All migrations through 00043 and the isolation suite passed in disposable local PostgreSQL 16. Type-check/lint and 237 unit tests passed; all 21 golden-path tests skipped without Clerk test keys. Live acceptance remains open. Next implementation: Phase C deliverables/review/advancement.

Release follow-up: [PR #40](https://github.com/studyworksprep/counselworks/pull/40) is open. Migration 00043 was applied and schema/RLS verified on CounselWorks as `20260908202359_task_owner_intent` under explicit user authorization. No backfill or app deployment. Existing security-advisor warnings are unchanged; see the [migration record](WORKFLOW_IMPROVEMENT_PLAN.md#pr-and-migration-follow-up--september-8-2026). Live acceptance remains open.

Phase C follow-up: [implementation record](WORKFLOW_IMPROVEMENT_PLAN.md#phase-c-implementation-record--september-8-2026). PR #40 is merged; local branch `codex/workflow-phase-c` adds exact deliverable review, the counselor review queue, atomic task/step transitions, preserved downstream work on reopen, and transactional/idempotent materialization. Migration 00044 remains unapplied to production. Type-check/lint and 242 unit tests pass; fresh migration/isolation/review suites and 12 concurrent materialization attempts pass. All 25 E2E tests skip without Clerk development keys. Live acceptance remains open; next implementation is Phase D.

Phase D follow-up: [implementation record](WORKFLOW_IMPROVEMENT_PLAN.md#phase-d-implementation-record--september-9-2026). Shared editable plan previews now serve student workspaces, templates, cohorts, and college supplements. Saved settings, scoped duplicate prevention, explicit repeat plans, accepted application-schedule changes, and firm-calendar task dates are implemented locally. Migration 00045 (after 00044) remains local. Legacy settings preservation is an explicit per-plan action; no automatic historical owner/date/completion backfill. Live acceptance remains open; next implementation is Phase E notifications and audit handoff.

Phase E follow-up: [implementation record](WORKFLOW_IMPROVEMENT_PLAN.md#phase-e-implementation-record--september-9-2026). Phases C–D are open in [PR #41](https://github.com/studyworksprep/counselworks/pull/41); Phase E is isolated on `codex/workflow-phase-e`. Transactional notices/audit, actual-recipient checks, consolidated plan publication, task email preferences, overdue/reviewer reminders, current next-action context, and durable retry receipts are implemented locally. Migration 00046 follows 00044–00045; no production changes or backfill. Local database/handler tests pass, while all 25 browser tests skip and real Inngest scheduler/email acceptance remains open. Next: combined live acceptance and release review, not another implementation phase.


## UX/UI follow-up — September 9, 2026

[UX1 implementation and verification record](UX_UI_IMPLEMENTATION_PLAN.md#ux1-implementation-record--september-9-2026): staff-only roster/count and guarded membership actions, plus consistent global My Tasks ownership, are implemented on `codex/ux1-roles-task-ownership` from merged main `cb7ccb0`. Type-check/lint, 287 unit tests, webpack production build, disposable migration/isolation/regression SQL suites, and four independent live UX1 role tests pass. Full browser regression remains blocked at upload by missing local Inngest configuration (10 passed, 1 failed, 3 skipped, 11 not run); Stripe and actual email delivery remain unverified. No UX1 migration or backfill is needed and no deployment/production migration was performed. **At the UX1 handoff, next was UX2**; see the subsequent record below.

[UX2 implementation and verification record](UX_UI_IMPLEMENTATION_PLAN.md#ux2-implementation-record--september-9-2026): responsive entity rails, student summary/body grids, labeled narrow task cards, wrapping workflow/assignment controls, and keyboard section overflow are complete locally on `codex/ux2-responsive-workspaces`, based on UX1 `2a4a886`. Type-check/lint, 287 unit tests, and webpack build pass. All eight UX1/UX2 live role checks pass; owner/counselor use all five planned widths, student/parent use phone and desktop. Full configured suite: **18 passed, 1 failed (upload/Inngest), 3 skipped, 11 not run**. No migration/backfill is required. Existing phone invoice wrapping is recorded for UX5. No push/deployment/production migration was performed. **At the UX2 handoff, next was UX3**; see the subsequent record below. Broader workflow/email/payment gates remain open.

[UX3 implementation and verification record](UX_UI_IMPLEMENTATION_PLAN.md#ux3-implementation-record--september-10-2026): shared status filters, counted staff review entries, independent student personal/waiting previews, permission-checked missing-task recovery, matching weekly workflow metrics/destinations, counselor plan navigation, parent College Lists naming, readable canonical message references, and date-specific timezone labels are implemented locally on `codex/ux3-task-navigation` from merged main `80d6d43`. Type-check/lint, 297 unit tests, webpack build, and disposable migration/isolation/workflow SQL suites pass. Three targeted live role journeys passed, including actual staff recovery and cleanup of generated records; owner review entry was checked manually. Final configured browser suite: **21 passed, 1 failed (upload/Inngest), 3 skipped, 11 not run**; all eleven UX1–UX3 live checks, staff axe, and booking passed. No migration/backfill is required; no deployment or production migration was performed. **At the UX3 handoff, next was UX4**; see the subsequent record below. Broader email/payment/workflow release gates remain open.


[UX4 implementation and verification record](UX_UI_IMPLEMENTATION_PLAN.md#ux4-implementation-record--september-10-2026): collapsible plan summaries, persistent non-overlay actions, wider assignment dialogs with keyboard focus containment, retained invalid/failed-request edits, readable metadata, and confirmation links to actual student workflow instances are complete locally on `codex/ux4-plan-preview`, based on unpushed UX3 `af4af15`. Type-check/lint, 297 unit tests, webpack build, and disposable migration/isolation/workflow SQL suites pass. All four targeted UX4 role journeys passed with cleaned-up local fixtures and five-/twelve-step phone/desktop review. Final configured browser suite: **25 passed, 1 failed (upload/Inngest), 3 skipped, 11 not run**; all fifteen UX1–UX4 role checks, staff axe, and booking passed. Global stale external-account cleanup was disabled after automatic approval review rejected it; `E2E_SKIP_STALE_CLEANUP=1` is documented in E2E.md. No migration/backfill is required, and no push/deployment/production migration was performed. **At the UX4 handoff, next was UX5**; see the subsequent record below. Broader release gates remain separate.

### September 10 production dashboard incident

After merged PR #45, the owner dashboard failed with `Unable to load review queue` (Vercel digest `2062702058`, Supabase HTTP 400). A read-only check of production project `bfgiiapopzexrrcpsmyh` confirmed `tasks.reviewer_user_id` and `tasks.needs_attention` are absent; migration history lacks workflow migrations 00044–00046. The new dashboard review-count query exposed that existing application/schema mismatch. Local verification used migrations through 00046 and did not establish production compatibility.

The separate dashboard repair isolates queue failures across Dashboard, Tasks, and Needs review. It displays an explicit unavailable state, never a misleading zero/empty queue, and records the underlying database error code/message server-side. Authorization and queue eligibility are unchanged. This contains the page failure; it does **not** enable review, schedule, or notification features on the old production schema. Production migrations remain a separately authorized rollout, and none were applied in this incident response. UX5–UX6 is paused for this repair.

Repair verification: type-check, lint, 301 unit tests (40 files), and production webpack build passed; four targeted live browser checks (staff axe, counselor queue/metric/recovery, student ownership, parent ownership) passed against the restarted local app. The new server-render test injects the missing-column error and verifies owner dashboard content remains available with an explicit queue outage. Tests also distinguish successful empty queues from failures and ensure no broader authorization retry. Production was inspected read-only; no data, schema, deployment, or configuration was changed.

### Production workflow migrations — September 10, 2026

After explicit user authorization, applied the exact checked-in migrations 00044–00046 to production Counselworks (`bfgiiapopzexrrcpsmyh`) in order through the Supabase migration tool:

- `20260910142119` — `task_deliverable_review` (00044)
- `20260910142129` — `workflow_plan_schedules` (00045)
- `20260910142140` — `task_notifications` (00046)

All three succeeded and are recorded in production migration history. Read-only verification confirmed the formerly failing review predicate now executes; the original two tasks, one workflow, and seven steps remain. Both existing tasks retain simple completion, unset calendar-date overrides, and revision zero. No task notification event rows were created by the rollout. Relevant tables retain RLS; new inspected RPCs are SECURITY INVOKER, deny anonymous execution, and restrict notification claiming/reminder enqueueing to service role. Security advisor findings are unchanged from the preflight baseline (three existing search-path warnings and existing auth-helper definer grants); no new findings. Existing advisor details: https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable and https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable .

PR #46 was already merged at `9473ddc` when the rollout was recorded. The missing review schema is resolved at the database level; an authenticated production browser reload was not performed by the agent. No production records were backfilled, no notifications were sent as a test, and no app deployment was initiated. Actual email/scheduler/payment acceptance remains separate. UX5–UX6 work remains on `codex/ux5-ux6-family-acceptance`, fast-forwarded to merged main.


## UX5 family priorities — September 11, 2026

[UX5 implementation and verification record](UX_UI_IMPLEMENTATION_PLAN.md#ux5-implementation-record--september-11-2026): child-first family dashboard, compact signature/payment notices, dedicated billing and portal preferences, separated personal/firm settings, readable phone invoices, and day-based booking with nearby confirmation are complete locally on `codex/ux5-ux6-family-acceptance`. All seven UX5 live checks passed using owner, counselor, student, and both parents with a second-child fixture; booking conflict recovery preserved notes/attendees and the selected parent alone could complete their task. Type-check/lint, 301 unit tests, production build, and disposable migration/isolation/workflow SQL suites passed. No migration/backfill or production change is required. **Next at this phase commit: UX6 — Integrated acceptance and handoff**, authorized in the same session.


## UX6 integrated acceptance — September 11, 2026

[UX6 implementation and verification record](UX_UI_IMPLEMENTATION_PLAN.md#ux6-implementation-record--september-11-2026): **UX1–UX6 are complete locally.** All 29 dedicated role tests passed; final configured full browser suite is **51 passed, 3 Stripe skips, zero failures/unreached tests**. Local Inngest enabled the previously blocked upload/document-review and downstream golden path. The populated essay journey now verifies revision, resubmission, approval, the actual dependent next action, private staff visibility, both parents, and a second child. Integrated acceptance also fixed application calendar dates shifting a day across timezones; staff, portal, and print views share the calendar-date formatter. Type-check/lint, **305 unit tests**, webpack build, and disposable isolation/workflow SQL suites passed. No migration/backfill or production change is required. **Exact next phase: none in this UX plan; next delivery step is PR review.** Actual scheduled notification/email receipts, Stripe onboarding/payments, and deployed role smoke checks remain independent release gates. No deployment or new production migration was performed.


## Connected college-to-application workspace — November 12, 2026

Extends the existing college, application, essay and task paths without creating a
parallel service layer. Migration 00050 adds atomic/idempotent application and
prompt-assignment RPCs plus immutable assignment-source metadata and character
limits. Three role-specific college routes share one authorized view; parents can
read only explicitly family-shared essays. Existing lists have an explicit
required-assignment action; optional/conditional responses require counselor
review. See [the implementation and acceptance record](COLLEGE_PROMPT_LIBRARY.md#connected-college-workspace--november-12-2026).
No production deployment or migration is included in this implementation.

Final local acceptance: **56 browser checks passed, 3 Stripe skips, no failures
or unreached tests** against the production build. All three personas, responsive
layouts and accessibility passed. Type-check/lint, 315 unit tests, all six SQL
suites, and the 12-request application-creation race passed. The 21-school
collection retains six explicitly unverified sets; content review and production
release remain separate from the completed workspace implementation.

## Linked student portal account status — November 12, 2026

The college workspace was released to production in PR #48 (`f2d2124`), with
migrations 00047–00050 applied and release CI green. Follow-up live testing found
that the student overview inferred account existence solely from invitation
history, while the invitation action correctly checked the linked user identity.
Existing accounts without an invitation record therefore appeared unregistered.

The overview now uses the same `isPlaceholderUser` check as the invitation action,
shows the current linked account email, and suppresses duplicate invitations.
Failed identity lookups display an unavailable state; accepted invitations with
an incomplete identity link are distinguished from joined accounts. Provider
identity stays server-side. No database migration, account relinking, membership
change, or invitation delivery is required for this display correction.

Local verification: production build, type-check, zero-warning lint, **322 unit
tests**, and all **five UX1 browser checks** passed. The new read-only regression
uses an existing student account with zero invitation-history records and checks
the linked-account label, current email, absence of the invite button, and phone
layout. Existing owner, counselor, student, and parent checks also pass.


## Client proposals — November 12, 2026

A counselor can now write a proposal for a **prospective** client (no family record needed), email it, and have the client review and approve it from a private link; an approved proposal becomes a service agreement through the existing agreement flow. Implemented on `claude/client-proposal-generator-73b785`, rebased onto `main` at `24f2ca3` (PR #49), and merged as [PR #50](https://github.com/studyworksprep/counselworks/pull/50) (`b6c3374`); migration **00051** (`proposals`, firm_id + staff-only RLS + isolation coverage). Released to production the same day — see the rollout record at the end of this section.

- **What a proposal holds.** Parent name and email, student name and class year; a title, optional personal note, and services list; total cost, discount percent, and discounted cost (type the percent or the discounted cost — the other follows, and a triple that disagrees is refused); one of four payment structures — half at signing / half when the final application is submitted or by a set date (January 1 of senior year by default), deposit + monthly, deposit + quarterly, or a custom schedule; an optional included test-preparation lesson pack with the price of each additional session; terms & conditions (editable starter terms); and a valid-through date. Enums live once in `src/lib/constants/proposals.ts`; deposit cadences reuse the billing `monthly` / `quarterly` values.
- **One schedule, three uses.** Every structure resolves through `src/lib/proposals/schedule.ts` to the same line shape the agreement stores, so the schedule previewed in the builder, shown to the client, written to `agreement_installments`, and invoiced is the same list. The server recomputes price and schedule from the raw inputs; nothing computed in the browser is trusted.
- **Lifecycle.** `draft → sent → approved`, plus `withdrawn`; "expired" and the two agreement states are derived for display, never stored. Terms are editable until approval and frozen after (Duplicate starts a new version). Sending mints the link; resending re-emails the same link; withdrawing revokes it. Staff can record an approval given off-line. A voided agreement returns the proposal to Approved.
- **Into the agreement.** `sendAgreement` was split into a thin form parser and a shared `issueAgreement` core; `sendAgreementFromProposal` feeds that core the proposal's price, its schedule line for line, and an appendix of the accepted terms placed in the snapshot before hashing. The prospect becomes a household (parent as primary contact, student provisioned like any other) by composing the existing create actions, or the proposal is attached to an existing family.
- **Personas.** Counselor/owner: `/proposals` list, builder, preview, send, convert (nav entry under Clients, `manage_clients`). Parent: the public `/proposal/<token>` page as a prospect, then the accepted terms inside the agreement on `/sign/<token>` and, once invited, the family portal's agreement page. Student: nothing — a deliberate decision, as with billing. Security model in `docs/SECURITY.md` ("Client proposals").

Verification: type-check, zero-warning lint, and **391 unit tests** pass (69 new in `proposals.test.ts`: pricing, all four schedules, terms text and fingerprint, lifecycle rules, validation, the edit form's row → form → payload round trip, the access matrix, and both email templates). All 51 migrations, both seeds (fixtures twice), and the college-prompt, college-workspace, isolation, task-deliverable, workflow-plan, and task-notification SQL suites pass on a clean database; the new isolation checks were confirmed to fail against a deliberately weakened policy. `tests/e2e/proposals.spec.ts` (5 serial scenarios, stable E2E staff logins, a never-signed-in browser for the prospect) and the staff axe scan pass against a local dev server running this branch, and `next build` succeeds. Two throwaway Playwright checks (not committed) confirmed that the original Send-agreement form still works after the refactor and that a signed-in parent and student are bounced from `/proposals`. Not run here: the full golden path (it would mint new Clerk dev users) and the three Python race scripts; the only change that touches the golden path is the route-denial assertion added to step 14. Real email delivery was not exercised — the local environment has no Resend key, so sends took the reported-failure path; the templates are unit-tested.

Known limitation carried in from the agreement flow: the signed-agreement and invoice PDFs draw with a WinAnsi font, so a name or typed text outside Latin-1 (for example Vietnamese, Polish, or CJK characters) makes PDF generation throw when an agreement is fully executed. Proposals put more typed text into agreements, which makes this more likely to be hit; generated proposal wording is kept WinAnsi-safe and tested, but the renderer itself needs a Unicode font. Tracked as a follow-up.

### Production rollout — November 12, 2026

After explicit user authorization, the exact checked-in migration 00051 was applied to production Counselworks (`bfgiiapopzexrrcpsmyh`) through the Supabase migration tool as `20261112171737` — `client_proposals`, about five minutes after PR #50 merged.

- **Pre-flight (read-only):** migration history ended at `connected_college_workspace` (00050); no `proposals` table and no conflicting index names existed; every referenced table (`firms`, `families`, `users`, `service_agreements`) and helper (`firm_id()`, `is_staff()`, `set_updated_at()`) was present. The applied SQL was byte-identical to the file on the merged commit.
- **Verified afterwards (read-only):** `proposals` exists with 35 columns and zero rows; RLS is enabled with the single `proposals_staff_access` policy (`firm_id = firm_id() AND is_staff()` for both USING and WITH CHECK); all eight named constraints, the four foreign keys, six indexes, and the `updated_at` trigger are present; `authenticated` and `service_role` hold table privileges and `anon` holds none. No rows were written or backfilled.
- **Advisors:** security findings are unchanged and none names `proposals` — the existing [mutable search-path functions](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable) (`set_updated_at`, `clerk_user_id`, `is_staff`, `settle_invoice`) and the auth-helper definer functions callable by [anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) and [signed-in](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) roles (`firm_id`, `current_user_id`, `current_member_role`, `user_visible_in_current_firm`). The performance advisor was not run.
- **Live site:** the deployed app serves the new routes — an unknown `/proposal/<token>` is a plain 404 and `/proposals` sends a signed-out visitor to sign-in. An authenticated production walk-through (writing a proposal and emailing it through the production Resend configuration) was **not** performed by the agent and remains the owner's smoke test.

Later the same day the feature was extended by separate changes that the section above does not describe: [PR #51](https://github.com/studyworksprep/counselworks/pull/51) (clients can decline a proposal with feedback, and a redesigned client page; migration 00052, present in the production migration history as `20261112183256` — `proposal_rejections`) and [PR #52](https://github.com/studyworksprep/counselworks/pull/52) (wording that separates approving a proposal from signing the contract). The rejection model is in `docs/SECURITY.md` ("Client proposals"). This record covers only the 00051 rollout.

## Annual prompt coverage and maintenance — November 13, 2026

Firm-owned prompt revisions are implemented in 00054, with a due/unverified
review queue, annual copying, editable requirement/source/limit fields, private
staff evidence, owner/admin publication, immutable history and stale-editor
protection. Published requirements feed all three existing college workspaces;
logical question identity preserves existing assignments and writing. Private
review evidence has separate staff-only RLS, including direct API reads. No new
service-role client or scheduled notification job is introduced.

Migration 00055 incorporates the prior live fall-2027 UVA Nursing evidence
(conditional, 300-word maximum; 250 suggested), leaving five schools explicitly
unverified pending current Common App/USC Honors access. Rechecking public
pages is recorded without implying cycle-specific verification. The requested
six-school verification is therefore not complete. See the detailed evidence,
usage and acceptance record in [COLLEGE_PROMPT_LIBRARY.md](COLLEGE_PROMPT_LIBRARY.md#annual-maintenance-and-remaining-evidence--november-13-2026).


### Approved rollout and live-form follow-up

The user approved PR #56's live rollout. Exact migrations 00054–00055 are now
installed, PR #56 merged at `fbc6b48`, and production deployment
`dpl_HApoTvcDuyMEMnVrcHhF4FKe5dYc` is READY. The authenticated annual-review
screen was checked live. Existing writing/version fingerprints are unchanged;
new RLS/RPC checks and the security advisor comparison pass, and the post-release
error scan is empty.

The supplied test Common App account now establishes current requirements for
SMU, Carnegie Mellon, William & Mary and Florida. Migration 00056 records these
sources, 57 total summaries and 30 universal response slots. Optional/conditional
responses remain explicit staff assignments; W&M uses two choice slots, not six
assignments. South Carolina's separate Honors form remains unavailable, so that
one school stays under review. Temporary test-account selections were restored;
no writing, signatures or submissions were entered. See the evidence and release
record in COLLEGE_PROMPT_LIBRARY.md.

### Student interview and narrative bank — November 13, 2026

Implemented a three-stage onboarding interview using all 58 original Getting to Know You questions plus four priority/support questions, with a separate eight-question interview for each parent. Staff can select whose interview they are reviewing, ask response-linked follow-ups, and close/reopen replies. Students can capture original experiences as stories, connect supporting stories into narratives, confirm their voice, and link stories to existing essays for reuse tracking. Profile records and essay writing/sharing are not overwritten.

Migration 00057 adds six tenant-scoped tables with RLS and guarded revisions. Original response snapshots have separate student/staff-only storage; family sharing an edited story never exposes its original source. Family-visible stories and narratives require student confirmation. Counselor edits return shared material to a draft pending reconfirmation, and withdrawing supporting story access also hides related narratives. The query/action layer repeats ownership and audience checks independently of RLS; no new service-role call sites, environment variables, model calls, or background jobs.

Validation: 433 unit tests, type-check and zero-warning lint pass. All 57 migrations and repeated fixtures apply from an empty database; the interview, prompt library, prompt maintenance, connected workspace and isolation suites pass. Local security advisors report four existing findings and none for the new interview objects. The production-build browser run passed 34 checks across the full golden path and the 13-case interview journey, with two local Stripe checks skipped. All three role surfaces passed mobile overflow and accessibility checks. A final small guard prevents capturing a story while its response has unsaved edits. See `docs/STUDENT_INTERVIEW.md` for the flow, ownership model and rollout requirements.

Approved rollout completed in PR #58 at merge `217bb37ba76d11000c78f59ac7fe15143eaf9018`. Migration 00057 was applied before the application deployment; the production deployment is READY on counselworks.io. Existing profiles, essays and saved versions retained identical fingerprints. The live counselor workspace was verified; separate production student/parent sign-ins were not performed.


### Counselor strategy brief — November 14, 2026

The interview workspace now includes a **Strategy brief** view for counselor synthesis of priorities, constraints/support, strengths/experiences, possible narrative threads, student/parent perspectives, and next questions/actions. A seventh section holds permanently private counselor notes. Each section starts as a counselor-only draft and can explicitly be shared with the student. References link back to the exact interview answer or story/narrative, retaining respondent identity and source revisions.

Only the student can confirm accuracy, request a discussion/correction, add a review note, or approve parent access to a shared section. Parent sharing includes the section and that student note together; both guardians see the same family audience. Every linked source must independently permit family access. Private parent evidence cannot be published to the student. Source withdrawal or revisions pause access as appropriate; counselor edits preserve earlier student feedback while resetting student confirmation and parent consent. Unsaved and simultaneous edits retain text and prevent navigation/data loss.

Migration **00058** adds one tenant-scoped table with RLS, invoker-only helpers, fixed search paths, and mutation guards. The query/action layer independently enforces the audience and source rules. No profile/interview/essay writing is overwritten, and no new service-role call site, model call, job, email notification, environment variable or automatic backfill is introduced. See [STRATEGY_BRIEF.md](STRATEGY_BRIEF.md) for the flow and acceptance coverage. Unit/type/lint/build checks, fresh migration/seed runs, SQL ownership/source/consent/isolation checks, and the real counselor/student/two-parent journeys cover the implementation; final run results are recorded in the pull request.

Approved rollout completed in PR #59 at merge `7d1720faa1b0594b1e514d1546a17f63814dde9d`. Migration 00058 was applied before the application deployment; production deployment `dpl_4CX1mdUCWqcZEiSZ3KC3PJ3aBrdH` is READY on counselworks.io.

### Essay planning board — November 14, 2026

The board connects each college's current requirements to assigned response drafts, proposed angles, stories and narratives. Counselors can assign missing required responses and explicitly choose optional/conditional responses. The board preserves assigned wording/limits and existing writing while showing updated published requirements for comparison. Missing or unverified coverage stays explicit. General essays remain available alongside application responses.

Students and their counseling team can plan with experience-based or research/college-fit approaches. Required assignment gaps, missing angles/material, changed sources and review needs are visible. Same-college overlap follows narratives through to supporting stories, deduplicating each essay; the material bank also shows reuse across colleges. Research responses can be reviewed without forcing a personal story. The writing and essay-review lifecycle stays separate from plan review.

Only students confirm plans and approve parent access to notes/approaches. Essays and all connected material must independently allow family access. Parents have a read-only partial board with counts and reuse derived only from shared material; original source snapshots and hidden note/assignment counts remain private. Counselor revisions and connection changes pause parent note access for a fresh student review. Unsaved/stale edits retain their text, and connection updates plus plan saves commit or roll back together.

Migration **00059** adds tenant-scoped `student_essay_plans`, extends the existing canonical essay links to narratives, and guards roles, identity, consent, revisions and connected-source versions. Query/action authorization independently enforces the same boundaries. No additional service-role call sites, environment variables, external models, emails, background jobs or backfills. See [ESSAY_PLANNING.md](ESSAY_PLANNING.md) for the flow and acceptance coverage. This implementation is separate from production rollout; apply the reviewed migration before deploying its application code.

Approved rollout of PR #60 completed at merge `ecdebdc9261d7184b1573acb3bff2cf116969936`. Production migration `20261114211421 essay_planning_board` installed migration 00059 before application deployment. Deployment `dpl_F2FsGh9dc4SjA81oZqAvnKPbzT5r` is READY on counselworks.io. Existing writing fingerprints and security-advisor findings remained unchanged. The authenticated student planning board, editor and sharing gate were checked live without saving test content.

### Connected essay drafting and revision — November 14, 2026

The existing editors now keep the response plan, preserved prompt/limits, connected stories/narratives and an editable section outline beside writing. Counselors can import their existing outline assistance explicitly; students review plans, material and outlines separately from essay approval. Changed prompts, plans or source revisions flag review needs. Open outline editors retain the context originally displayed, reject stale saves and preserve unsaved work.

Counselor feedback can become a student-owned revision task linked to its immutable comment, quote and saved version. The existing task and essay-review flows handle completion and resubmission separately. Saved-version comparisons highlight additions/removals and identify actual submissions going forward; autosave working text remains distinct from a saved feedback/version snapshot.

Only students approve parent access to reviewed outlines, with independent family permission required for essays, plans and every source. Parents receive current shared writing and approved planning material, without private feedback, revision tasks or draft/submission history. Withdrawing an essay also hides derived revision work. Migration **00060** supplies the RLS and guarded write paths; authorization is repeated in queries/actions. No new service clients, dependencies, model calls, jobs, emails, environment variables or backfills. See [ESSAY_DRAFTING.md](ESSAY_DRAFTING.md). Implementation and production rollout are separate; see the release record below.

Approved rollout of PR #61 completed at merge `84691850e378dc19e29ae90f85087ac4d05bfbbc`. The merged application deployed before the database update; migration `20261114235506 connected_essay_drafting` was subsequently applied with explicit approval. Existing essay and version fingerprints and task counts matched the pre-update baseline, security advisors were unchanged, and the live student editor loaded without saving test content.

### Application readiness dashboard

The dashboard is a read-only, persona-filtered view of each student's college deadlines, requirements coverage, application checklist, essay progress and linked work, with links back to existing workflows. It uses the firm's calendar day for deadline attention and does not infer submission or completeness from partial information. Parents see only shared work, with no hidden essay counts or unassigned-prompt claims. Counselors and students see required response gaps; students and parents have dedicated navigation and counselors can enter from the student workspace. No migration or new automation is required. See [APPLICATION_READINESS.md](APPLICATION_READINESS.md).

### Counselor caseload view

Builds on the deployed readiness dashboard (PR #62, merge `492d14c`). A staff-only caseload view combines student/counselor/year/college/attention filters with deadline verification, prompt gaps, essay review and overdue linked task actions. Filters narrow existing assignment scope; firm-wide roles retain their established read access. Each next action opens its existing authorized workflow. Compact paginated metadata reads avoid loading private source text or a complete planning board per student. No new migration, automation or production rollout. See [COUNSELOR_CASELOAD.md](COUNSELOR_CASELOAD.md).

### Final application review and submission handoff — November 16, 2026

Applications and readiness cards now link to saved-version review packets,
independent student/counselor approvals, clean response copying/text export and a
student-recorded external submission. Working changes invalidate current review
without erasing prior approvals. Packet submission and the existing tracker
update together; manual tracker status changes do not create packet evidence.

Only students grant parent access, and every response must remain independently
family-visible with matching current writing/version. Parents see application
status and explicitly shared packets, without coaching or source history.
Assignment and read-only role restrictions remain enforced at every entry point.
Migration **00061** is additive and must precede its application rollout. No
production migration or deployment is part of this implementation. See
[APPLICATION_FINAL_REVIEW.md](APPLICATION_FINAL_REVIEW.md) for behavior and checks.

### Application follow-through — November 16, 2026

Submitted applications now have receipt, applicant-portal and materials tracking,
with sent/received/waived distinctions, dated milestones and independently authorized
document links. Source-linked follow-ups use the existing task/reminder queue,
explicit owners and calendar dates; counselors can reassign/reschedule and students
can reschedule their own work. Completion never asserts college receipt. Confirmed
receipt or waiver closes outstanding reminders for that item.

Only students grant item-level parent sharing. Content changes withdraw consent
and narrow derived task visibility transactionally; direct reads and queued
notifications recheck access. Parents can complete their own shared follow-ups.
Assignment, read-only staff, document and submission-packet rules remain enforced.
The counselor caseload adds follow-through actions and a filter. Migration **00062**
is additive and precedes rollout. See [APPLICATION_FOLLOW_THROUGH.md](APPLICATION_FOLLOW_THROUGH.md).

### Decision and enrollment workspace — November 16, 2026

Applications now lead to dated, immutable decision history and a current outcome
synchronized with the college list. Assigned counselors record decisions and
confirmed enrollment; students and the counseling team manage waitlist/deferral
follow-up and enrollment checklists. Linked post-decision letters use the existing
editor without changing the original submission packet or application readiness.

Only students share working steps with parents. Edits withdraw consent and narrow
linked tasks transactionally; resource links and queued reminders recheck access.
Parents can complete only their own shared follow-ups. New decisions retire old
open reminders while preserving history; earlier steps require explicit review
before reuse. Counselor caseload actions include requirement deadlines and
missing plans. Migration **00063** precedes rollout. See
[DECISION_ENROLLMENT.md](DECISION_ENROLLMENT.md) for behavior, privacy and validation.

### Shared student context and interview assistance — November 16, 2026

The Interview & Stories workspace adds explicit source selection and private AI
questions, possible stories, tentative themes and counselor strategy notes.
Context is bounded by the interview respondent, with confirmed bank entries and
reviewed brief sections subject to current source permissions. Parent interviews
remain a separate voice. Reviewed suggestions enter existing follow-up, bank and
brief flows; confirmation, publication and family sharing remain explicit.

Source changes, skipped topics and access withdrawal invalidate cached output.
Database and app checks cover each persona, and a separate quota ledger enforces
limits even when prior suggestions are hidden. Migration **00064** precedes
rollout; no production change is part of implementation. See
[STUDENT_AI_CONTEXT.md](STUDENT_AI_CONTEXT.md).


## Proposal-to-agreement review — November 17, 2026

Proposal conversion now defaults to a built-in proposal-based agreement: a short
introduction plus the accepted proposal's services, program notes, included test
preparation, pricing and selected payment schedule. A firm template is optional
additional wording, rather than a required unexplained choice. No schema change
is needed; built-in agreements use the existing nullable `template_id`.

Staff choose the household, preview the complete agreement and actual signing
recipient, then explicitly confirm review before sending. Preview performs no
writes, provisioning or emails. Preview and sending share one snapshot renderer;
sending rebuilds and checks the document title, text, proposal version, household,
recipient and firm-local agreement date before any records are created. The
prepared snapshot is the exact document stored, hashed, signed and invoiced.
Normal family/template agreement sending still uses that shared renderer.

Validation: lint, type-check, **548 unit tests**, production Webpack build, and
all six proposal browser scenarios pass locally. The browser checks include
read-only preview, mandatory review confirmation, exact preview/signing-page
text equality, chosen payment schedule, optional firm wording, reissue, and
serious/critical WCAG checks on the review dialog. Counselor/owner prepare and
review; the parent receives the same agreement through the existing signing
link and family agreement renderer; students retain no pricing/agreement access.

## Standard proposal agreements — November 18, 2026

Proposal conversion now uses the firm's configured standard agreement instead of
a short wrapper and an accepted-proposal appendix. The contract is standalone:
no approval history, proposal title, validity date, or proposal program notes are
copied into its text. The covering email explains the proposal connection.

Migration **00066** adds the firm's standard-template reference, protected by the
existing tenant/staff RLS and a composite foreign key that rejects another firm's
template. Owners/admins choose the standard once in Settings; conversion has no
template picker and fails clearly if the standard is missing or inactive.

Structured fields fill the accepted services, student, graduation year, included
lessons/additional-session rate, actual discounted fee, signing payment, balance
and exactly the selected installment schedule. A separate 50%-of-fee field supports
the firm's minimum earned engagement fee without conflating it with a smaller
deposit. Service end and refund cutoff dates default to December 31 and May 31 of
the year before graduation and remain editable before preview. Missing template
fields cannot reach a sent contract, and changes to contract wording or dates
require another review. Existing sent snapshots remain immutable.

Personas: staff configure and review the standard; parents receive the reviewed
contract through the existing signing/family agreement surfaces; students gain
no agreement, price or template-administration access. No service-role call sites
or visibility scopes were added.

Local validation: zero-warning lint, type-check, **558 unit tests**, production
Webpack build, all six proposal browser scenarios (including accessibility and
exact preview/signing-text equality), the new database isolation/constraint suite,
and visual inspection of a five-page PDF generated from the prepared firm template.
Local email delivery was disabled; both covering-email formats are unit-tested.

### Saved-version essay coaching — November 19, 2026

The existing writing workspace adds explicitly selected saved-version coaching with selected student context, exact passage quotations, source citations and editable publication into the existing feedback thread. Requests stay private; reviewed feedback retains its version and selected provenance. Counselors can assign existing revision tasks from reviewed comments. Parent essay sharing publishes neither feedback nor saved-version history. Changed sources, prompts and access block stale publication; actual source withdrawal hides derived student feedback and revision work. Working writing, saved snapshots, submission and approval are unchanged. Earlier unversioned reviews remain labeled history, and their generation path is replaced. See [ESSAY_COACHING.md](ESSAY_COACHING.md). Approved production rollout completed in [PR #75](https://github.com/studyworksprep/counselworks/pull/75), merge `ac15372cdd70cb4db04996a547e706f95ad4905c`, with migration `20261119142742 saved_version_essay_coaching`. Production deployment is READY. Both PR and merged-release checks passed: 596 unit tests, 115 browser tests (42 existing opt-ins skipped), all 22 SQL suites and concurrency checks. Live saved-version/context previews and staff/student/parent access assertions passed with existing writing and sharing preserved. The preceding planning assistance shipped in PR #71 with production migration 67.

### Editable agreement terms and execution-date billing — November 19, 2026

Approved proposals now initialize an editable agreement setup: total fee, individual
payment labels/amounts/dates, signing payment, included services, lessons and optional
additional-session rate, plus client-specific terms. Staff can add or remove payments;
the server validates positive amounts, exact totals and chronological dates. Service
end and refund cutoff dates remain editable. The original approved proposal stays
unchanged. Preview and send use the same prepared text, and any material edit requires
a fresh review before sending. The covering email asks clients to review the final
commercial terms without putting proposal history into the contract itself.

New proposal agreements state that no payment is due before both signatures are
complete. Elapsed payment dates become due on the firm-local date of full execution;
future dates retain their schedule. Migration **00069** stores this policy at issuance
and prevents later mutation. Existing sent agreements default to their original policy.
Invoice records, archived PDFs, emails and post-signing schedule displays share the
same calculation. Billing summaries and the existing overdue-reminder job use the
firm's calendar so a payment issued late in the evening is not immediately overdue.

Personas: authorized staff edit and review before sending; parents see and sign the
reviewed agreement through the secure no-account link or the family portal, with the
resulting invoices on the existing billing surfaces. Students receive no new agreement
or financial access. No new service-role sites, visibility scopes or automation were added.

Local validation: zero-warning lint, type-check, **616 unit tests**, production Webpack
build, and the SQL default/immutability regression suite. All seven proposal browser
scenarios pass, covering edits, fresh preview, unchanged approved proposal, client signing and firm
countersigning, and elapsed-date invoices on staff and no-account client surfaces.
Real email delivery is disabled locally; email contents are unit-tested.

### Essay AI tool consolidation — November 19, 2026

The older staff brainstorm and outline entry points open the existing selected-context, cited planning workflow in the appropriate mode. The separate profile-based brainstorm and uncited outline generation actions are removed. Earlier results stay unchanged and staff-readable, including older saved formats; they remain labeled historical and uncited. Prompt analysis remains separate and checks centralized essay-write authorization. Student authorship, private review, provenance, quotas and independent sharing continue through the existing planning controls. This application-only follow-up adds no migration or automatic data conversion. The completed PR #75 production rollout is recorded above; this consolidation has its own application release. See [ESSAY_AI_CONTEXT.md](ESSAY_AI_CONTEXT.md).

Local validation for the consolidation: zero-warning lint, type-check, 622 unit tests and the production Webpack build passed. Four counselor/student/two-parent browser journeys passed with the real local app/database/authentication and a loopback provider fixture. Five earlier results, including an older format, remained readable and byte-for-byte unchanged as database JSON after new plan/outline saves and source-withdrawal checks. Only selected context reached the provider; earlier results and unselected profile text were excluded. Full hosted regression results are recorded in the consolidation PR. The consolidation subsequently shipped in [PR #79](https://github.com/studyworksprep/counselworks/pull/79), merge `685d7f82ba6e60ef6373f1fa774aaf0dab986447`, with its production deployment READY. No database update was required.

### Live-model AI guidance review — November 20, 2026

The [fictional quality review](AI_QUALITY_REVIEW_2026-11-20.md) exercises the actual
interview, planning and saved-version coaching generators. Structural acceptance
and selected-only payloads held in the paired sample, but semantic review found
unsupported initiative/agency, imposed meaning, counseling prerequisites and
length guidance. Prompt refinements improved some cases; material failures remain
documented. Positive controls also exposed an incorrect over-limit judgment, so
saved-version coaching now receives application-measured counts and limit flags.
The reusable corpus and raw fictional evidence preserve failures as well as
successes. No new migration, sharing rule or production data change is involved.
The proposed application changes retain mandatory review and student authorship;
an independent counselor review and stronger claim-level grounding are the next
quality steps. See the review record for validation and release status.

### Explicit needs-more-context outcomes — November 20, 2026

[PR #80](https://github.com/studyworksprep/counselworks/pull/80) merged as
`022a75b9ada7f85011935c6064bc8f7466edd73d`. The authorized follow-up therefore has
its own PR. Interview story, theme and strategy assistance can return an explicit
context gap with zero proposals, one useful question and selected-source citations.
Students return to their own response or cited stories; counselors review and edit
only a follow-up question. Existing confirmation, private history and independent
family sharing remain in effect. Migration **00070** enforces the outcome shapes
and question-only destination while preserving earlier result JSON and acceptance.
See [AI_NEEDS_CONTEXT.md](AI_NEEDS_CONTEXT.md) for behavior and rollout order.

### Student essay writing workspace — December 5, 2026

A walkthrough of the student essay pages found that submitting, getting feedback
and revising were unclear to a student. The essay list is now grouped by what
needs the student and says which college, how far along and whether a comment is
waiting. The writing view keeps feedback beside a draft that grows with the
essay, highlights quoted passages, supports replies, restores earlier versions
and keeps save, submit and the word count on screen. A submitted essay opens
read-only; editing it is a confirmed step, and a student's own edit returns the
essay to Draft instead of the misleading "Revision requested". Students and the
assigned counseling team are notified of comments, replies and review decisions
in the bell and, by preference, by email. Parents see none of the feedback.

Migration **00072** adds reply threading to `essay_feedback` (guarded, no policy
change) and changes only the status `write_essay` gives a submission withdrawn
by the student. One new Inngest function, `send-essay-activity-notification`,
has producers in the essay actions. See
[STUDENT_ESSAY_WORKSPACE.md](STUDENT_ESSAY_WORKSPACE.md) for behavior, security
notes, what was left out and verification. Apply the migration before deploying
the application code.


#### Production rollout — December 6, 2026

After explicit user authorization, the checked-in migration 00072 was applied to
production Counselworks (`bfgiiapopzexrrcpsmyh`) through the Supabase migration
tool as `20261206120746` — `essay_feedback_replies_and_withdrawal`, about twenty
seconds before [PR #89](https://github.com/studyworksprep/counselworks/pull/89)
merged as `2f2d0d9`. The migration went first because merging starts the
production deployment.

- **Pre-flight (read-only):** migration history ended at
  `supplement_source_checks` (00071). `guard_essay_feedback` and `write_essay`
  matched a clean database built through 00071 (same body hash, security mode
  and `search_path`), so replacing them overwrote nothing that existed only in
  production. `essay_feedback` had the expected columns, two guard triggers,
  four indexes and five policies. Production held three essays, all `draft`, and
  no feedback rows, so no existing essay changed status.
- **Verified afterwards (read-only):** the bodies of `guard_essay_feedback`,
  `resolve_essay_feedback_replies` and `write_essay` hash the same as a clean
  database built through 00072, which is how the pasted SQL was confirmed to be
  the checked-in file. `parent_feedback_id`, its self-referencing foreign key
  (`ON DELETE CASCADE`), `idx_essay_feedback_parent` and the
  `resolve_essay_feedback_replies` trigger exist. The five `essay_feedback`
  policies are unchanged and RLS is enabled. `anon` and `PUBLIC` cannot execute
  the new trigger function. No rows were written or backfilled.
- **Advisors:** security findings are the same ones recorded for the November 12
  rollout above and none names an object this migration touched. The
  performance advisor was not run.
- **Deployment:** Vercel reported the production deployment of the merge commit
  complete at 12:08 UTC. Signed out, the live site serves `/` and sends
  `/student-essays`, `/student-dashboard` and `/essays` to sign-in.
- **Not verified:** an authenticated production walk-through as student,
  counselor and parent; that Inngest Cloud registered
  `send-essay-activity-notification` after the deploy (until it does, comments
  and review decisions save but send no notice); and notification email through
  the production Resend configuration. These remain the owner's smoke test.
