# CounselWorks Security Model

**Status:** Phase 1 of `docs/FIX_PLAN.md` implemented. RLS enforcement is
code-complete and CI-tested; enabling it in production requires the two
external configuration steps in [Rollout](#rollout) below.

## Architecture: two enforcement layers

1. **Postgres RLS (tenancy + coarse role gates)** — migration
   `web/supabase/migrations/00016_rls_foundation.sql`. Every tenant table is
   scoped to the caller's firm via `public.firm_id()`, which resolves the
   Clerk JWT `sub` claim → `users` → active `firm_memberships` row.
   Staff-managed tables additionally require `public.is_staff()` for writes.
   Child tables without a `firm_id` (messages, meeting attendees, versions,
   workflow steps) are scoped through their parent. Message inserts must be
   sent as the authenticated user. The `users` table is restricted to
   self-or-same-firm visibility. `anon` has no grants at all.

2. **Application authorization (fine-grained)** — `web/src/lib/auth/authorize.ts`.
   Role-, assignment-, participation-, and `visibility_scope`-aware checks
   that RLS deliberately does not encode. Server actions call `requireStaff`,
   `requireDocumentAccess`, `requireConversationAccess`, and
   `requireTaskMutation` before touching records by ID. The decision logic is
   pure and locked by `web/tests/unit/authorize.test.ts` — fetch-by-UUID can
   never grant more than the corresponding portal list query.

RLS is defense in depth, not the sole enforcement: a forgotten `firm_id`
filter returns zero rows instead of another firm's data, and a compromised
or buggy query cannot cross tenants. Fine-grained visibility stays in the
app layer because those rules evolve with the product (see fix plan Phases
3 and 5, which relax specific write gates deliberately).

## Database clients

`web/src/lib/db/client.ts` exposes:

- **`getDb()`** — what all user-initiated reads/writes use. With
  `SUPABASE_USER_SCOPED_DB=true` it returns the user-scoped client (Clerk
  session token per request → RLS enforced as `authenticated`). Unset, it
  falls back to the service-role client and the app layer is the only
  enforcement — the pre-Phase-1 behavior.
- **`createUserClient()`** — the Clerk-token client behind `getDb()`.
- **`createServerClient()`** — service role, **bypasses RLS**. Allowlisted
  call sites only:
  - Clerk webhook (`src/app/api/webhooks/clerk`)
  - Secure signing link (`src/lib/agreements/signing-link.ts` loader and
    `src/lib/actions/public-agreement.ts` sign/pay actions, fix plan 12.7):
    the household opens `/sign/<token>` with no session — possibly no
    account at all — so there is no user to scope a client with.
    Authorization is the secret 48-hex token: unguessable, unique, revoked
    on void, rotated on resend. Everything is loaded from the ONE agreement
    the token resolves to and explicitly scoped by that agreement's
    `firm_id`; the actions act only as its recipient and never accept a
    firm/family id from the caller. Signing runs through the same
    `recordAgreementSignature` core as the portal.
  - Public proposal link (`src/lib/proposals/public-link.ts` loader and the
    `src/lib/actions/public-proposal.ts` approve/reject actions, migrations 00051/00052):
    a *prospective* client opens `/proposal/<token>` with no session and no
    account — they are not a user of the firm at all yet — and RLS on
    `proposals` is staff-only by design, so no user-scoped client can read
    the row. Authorization is the secret 48-hex token: unguessable, unique,
    minted on first send, revoked on withdraw. Everything is loaded from the
    ONE proposal the token resolves to and explicitly scoped by that
    proposal's own `firm_id`; only fields meant for the prospect are
    selected, and the action never accepts a firm, proposal, or family id
    from the caller. The approve action writes exactly one conditional
    update (status `sent` → `approved` or `rejected`, guarded by the row version), one
    audit event, and one notification to the proposal's author.
  - Stripe webhook (`src/app/api/webhooks/stripe`): the caller is Stripe,
    not a user — authentication is the signature check against
    `STRIPE_WEBHOOK_SECRET`, and each event is cross-checked against the
    invoice, firm, amount, and the firm's own connected-account id before
    any write (`checkoutSessionMismatch`)
  - Inngest jobs (`src/lib/queue/functions.ts`)
  - identity bootstrap & invitation provisioning (`src/lib/auth/resolve.ts`,
    `src/lib/actions/invitations.ts`, staff invites in `settings.ts`,
    placeholder contacts in `families.ts`, imported parents in
    `src/lib/actions/import.ts#runClientImport` (users-table lookup/insert
    only; every other import write is user-scoped), and the explicit /welcome
    onboarding actions in `src/lib/actions/onboarding.ts` — account linking
    and firm creation both run before the caller has any membership, so no
    user-scoped client can exist yet)
  - storage signing/uploads after app-layer authorization (`src/lib/storage`)
  - invoice generation on agreement execution
    (`src/lib/billing/generate.ts#generateInvoicesForAgreement`): runs inside
    the completing signature request, and the completing signer is often the
    parent — a portal role that deliberately holds no write privileges on
    money tables under RLS. Authorization is the two recorded signatures
    (the function verifies the agreement is `completed` before writing);
    every query is explicitly firm-scoped.
  - College Scorecard catalog sync (global `colleges` table has no client
    write policies: `actions/colleges.ts#syncCollegeScorecard`,
    `api/colleges/bulk-sync`, `actions/college-discrepancies.ts`)
    Bulk approval and auto-approval settings in `college-discrepancies.ts`
    do **not** use the service role. They call `approve_catalog_types` and
    `save_catalog_auto_approval` (00087) as the user, and the database checks
    that the caller is an owner or admin of the designated operator firm.
  - ICS calendar feed (`api/calendar-feed/[token]`): external calendar apps
    authenticate with only the secret per-counselor token — no Clerk session
    exists to scope a user client. The token is unguessable (48 hex chars),
    rotatable, staff-only, and every query is explicitly firm-scoped.

  Adding a call site outside this list requires documenting why RLS cannot
  apply (CLAUDE.md security rule 2).

## Rollout — RLS enforcement cutover (fix plan 11.6)

Do this in a **staging** Supabase project first, get the isolation suite
green against it, then repeat in production. Roll back at any point by
unsetting `SUPABASE_USER_SCOPED_DB` — no code or schema change in either
direction.

1. **Clerk:** enable the Supabase integration for your Clerk instance
   (Clerk Dashboard → Integrations → Supabase), so session tokens carry the
   `"role": "authenticated"` claim Supabase expects.
2. **Supabase:** register Clerk as a third-party auth provider
   (Dashboard → Authentication → Sign In / Providers → Third-party Auth →
   Clerk, using your Clerk domain).
3. **Apply *all* migrations** (currently through `00031`). `00016` is the RLS
   foundation, but every later migration that creates a tenant table ships
   its own policies — they must all be present, not just `00016`.
4. **Prove enforcement against the deployed DB** before flipping the flag:
   `psql "$DATABASE_URL" -f supabase/tests/preflight-rls.sql` must print
   `preflight passed`. It runs as the `authenticated` role with a Clerk-style
   JWT — the same enforced path the flag turns on — impersonating the
   deployment's own users, and it writes nothing (rolled-back transaction).

   Use `preflight-rls.sql`, **not** `isolation.sql`, against a real
   deployment: the isolation suite asserts against the two-firm personas in
   `seed/test-fixtures.sql`, which a real database does not have and must
   never be seeded with. `isolation.sql` remains authoritative in CI and
   anywhere the fixtures are loaded; the preflight is its deployment-side
   counterpart. Run both where you can.

   The preflight refuses to pass while any user holds more than one active
   membership — see "Known limits" below for why that is a blocker rather
   than a warning.
5. **Flip the flag:** set `SUPABASE_USER_SCOPED_DB=true` and deploy. `getDb()`
   now routes every user-initiated read/write through the Clerk-token client;
   RLS enforces tenancy underneath the app-layer checks (defense in depth).
6. **Smoke-test each persona** in the running app: counselor rosters load; a
   portal user cannot open another family's document by URL; financial
   (`aid_awards`), agreement (`service_agreements`), and per-user
   (`notifications`) data stays correctly scoped.
7. **Supabase Storage:** the `documents` bucket must have **no** permissive
   client policies (default). All storage access goes through server-signed
   URLs issued after `requireDocumentAccess`.

### Verify the crons actually fire

RLS enforcement doesn't touch Inngest jobs (they use the allowlisted
service-role client), but the cutover deploy is the moment to confirm the
scheduled work runs in the deployed environment (Phase-5/6 automation rule):

- Point the Inngest app at the deployed `/api/inngest` endpoint and confirm
  every cron registers: workflow deadline reminders + application deadline
  reminders + document-request reminders + overdue-invoice reminders (daily
  08:00 UTC), meeting reminders (hourly), message daily digest (13:00),
  weekly family digest (Mon 13:00), and workflow auto-advance (nightly 02:00).
- Trigger each once from the Inngest dashboard and confirm a success result
  (emails sent / notifications inserted) rather than an error.

## Routes not gated by Clerk

`src/middleware.ts` treats three API prefixes and two page prefixes as public. None of them is
unauthenticated — each carries its own credential, and the middleware entry
only means "Clerk does not gate this":

| Route | Authenticates with |
|---|---|
| `/api/webhooks/*` | Svix signature verification (`CLERK_WEBHOOK_SECRET`) |
| `/api/inngest` | Inngest request signing (`INNGEST_SIGNING_KEY`) |
| `/api/calendar-feed/[token]` | Secret 48-hex per-counselor token, rotatable, staff-only, plus the firm-wide kill switch (fix plan 11.5) |
| `/sign/[token]` | Secret 48-hex per-agreement signing link (fix plan 12.7): sign & pay with no account. Revoked on void, rotated on resend; unknown/voided tokens are a plain 404. Exposes only that agreement's text, schedule, and invoices to the link holder — the e-signature trust model. |
| `/proposal/[token]` | Secret 48-hex per-proposal link (migration 00051): a prospective client reviews and approves with no account. Minted on first send, kept stable on resend, revoked on withdraw; unknown, draft, and withdrawn tokens are a plain 404. Exposes only that proposal's own content to the link holder. The staff pages live under `/proposals` (plural) and stay Clerk-gated — the matcher is `/proposal/(.*)`, slash included. |

**Scope `INNGEST_SIGNING_KEY` to production only in Vercel.** In production,
`/api/inngest` requires signed requests and fails closed without the key.
Vercel previews return 404 for GET, PUT and POST before the SDK can sync or
execute jobs. Registering a preview under the same app ID can divert cron
traffic from production. After deploying, check that the active Inngest sync
points at the production build and that subsequent POSTs reach production.

**Never set `INNGEST_DEV` in a deployed environment.** It puts the handler in
dev mode, where `validateSignature` returns success *without checking
anything*. Combined with the route no longer being Clerk-gated, that would let
any caller invoke any background job. It belongs in local development and in
CI's ephemeral `e2e` stack only.

The last two were missing from this list until the 11.6 pre-cutover audit,
and their absence was not cosmetic: in production `/api/inngest` and
`/api/calendar-feed` both answered `307 → /sign-in`, so Inngest Cloud could
never sync the app (no cron had ever fired, nor could it) and no external
calendar could ever read an ICS feed. When adding a route that a
non-browser caller must reach, add it here and to `isPublicRoute` together.

## Isolation test suite

`web/supabase/tests/isolation.sql` impersonates each fixture persona
(`supabase/seed/test-fixtures.sql`: two firms — Alpha and Beta — each with
owner, counselor, parents, and a student) by assuming the `authenticated`
role with a Clerk-style JWT claim, then asserts **without any app-layer
filters**:

- unfiltered selects return only the caller's firm's rows (students,
  families, memberships, conversations, messages-via-parent);
- cross-firm reads, updates (even targeted by UUID), and inserts fail;
- the `users` table never exposes another firm's identities;
- portal roles cannot write staff-managed tables or grant themselves
  assignments;
- messages can only be inserted as oneself;
- Phase-10/11 tenant tables stay firm-scoped cross-firm (`document_requests`,
  `message_attachments`, `test_sittings`, `notifications`); students can
  fulfil a document request but not create one; `notifications` are per-user
  (a counselor cannot read another user's feed);
- client proposals (migration 00051) are staff-only: staff read and write
  their own firm's and never another's (even by UUID); a student and a
  parent read zero proposals and cannot insert or approve one through the
  table;
- unauthenticated sessions see zero tenant rows (the global college catalog
  is deliberately world-readable).

CI runs the suite on every PR against a clean Postgres with all migrations.
Locally: apply migrations + seeds, then
`psql "$DATABASE_URL" -f supabase/tests/isolation.sql`.

## Known limits (tracked in the fix plan)

- Portal roles can *read* firm-scoped rows of tenant tables at the DB layer
  (e.g. another family's `students` row); portal-facing SELECT filtering is
  app-layer by design. Tightening per-role read policies is a candidate
  hardening after Phase 3 settles the visibility model.
- `public.firm_id()` assumes one active firm per user (oldest active
  membership wins). `resolveUserAndFirm()` and the ICS feed route apply the
  same rule — they must, or the app context and RLS can resolve to different
  firms for a multi-membership user and every query returns zero rows once
  enforcement is on. (Both were unordered until the 11.6 pre-cutover audit.)
  Multi-firm staff accounts still need a real session-scoped firm switch in
  all three places; until then, verify before a cutover that no user holds
  more than one active membership:

  ```sql
  SELECT user_id, count(*) FROM firm_memberships
  WHERE status = 'active' GROUP BY user_id HAVING count(*) > 1;
  ```
- Parents are read-only in the app layer today; Phase 3 revisits.
- `modules/permissions/service.ts#canViewRecord` still uses a legacy
  `"counselor"` scope value the schema spells `"staff"`; superseded by
  `authorize.ts` and slated for cleanup.

## Phase C transactional task review (migration 00044)

User writes still use `getDb()`. The review/essay/materialization/instance RPCs are `SECURITY INVOKER` with a fixed search path, explicit firm scoping, active-member/student relationship checks, and caller identity checks for authenticated sessions. Anonymous execution is revoked. Existing table RLS remains in effect; no new service-role call site or privileged function was added. The task status trigger synchronizes workflow state inside the caller's transaction.

`supabase/tests/task-deliverables.sql` exercises real authenticated fixture identities, stale submissions, cross-firm and selected-parent denial, rollback on injected failures, and reopen behavior. `supabase/tests/task-materialization-race.py` runs concurrent transactions against a disposable fixture database. Both run in CI. These tests do not replace the outstanding Clerk/Storage/browser acceptance or strengthen the previously documented coarse same-firm table policies.

## Phase D plan settings and schedules (migration 00045)

New plan assignment uses the existing authorized query/action/workflow layers and user-scoped client. One resolver prepares both single/cohort previews and saved settings; the save repeats identity/source checks. Invoker RPCs validate active actor membership and student relationships. Assignment locks the student/template/college scope to prevent concurrent duplicates; explicit repeat keys are idempotent and cannot be reused across scopes. Source timestamps are checked under row locks before creating an instance and its steps together. No new service-role call site or tenant table is introduced.

Application schedule writes recompute and compare the accepted proposal inside the same transaction as the application, steps, and linked tasks. Manual, completed, cancelled-plan, and unrelated application dates are excluded. Instance edits validate eligible owners, compare the displayed step revision, and update saved settings and linked tasks together. Staff/student/parent renderers use saved audience/instructions/dependency values; hidden prerequisite text stays redacted. Active-plan counts and student links are tenant/caseload scoped. Existing RLS is retained (the authorization-layer limitations described above are not claimed fixed by these RPCs).

Calendar task inputs write `due_on`; the database derives `due_at` at the end of that date in `due_timezone`. Timed inputs retain their timestamp. No historical due timestamps, owners, or completion states are automatically changed. The explicit, repeatable **Preserve current plan settings** action freezes one legacy plan's effective settings and records its date provenance as unknown; historical templates cannot silently mutate unsnapshotted work. Template deletion cannot cascade into student work. Migrations 00044 and 00045 must be reviewed and applied before deployment; neither was applied to production in this implementation session.

## Phase E task notices and delivery (migration 00046)

Task inserts and meaningful transitions create notification/audit rows in the same transaction. Invoker functions retain RLS; payload protection permits authenticated clients to change only the notice read state. Notice SELECT additionally checks current active membership, actual owner/reviewer identity, task audience, and student/family/staff assignment. Keyed task audit rows are staff/caseload scoped. The feed repeats authorization for the service-fallback path. Next-action names are resolved at read time, never frozen into a notification body or email receipt where a later visibility change could expose them.

The existing Inngest service-role client is used for the periodic task notice drain and daily reminder handler. `claim_task_notices` and `enqueue_task_reminders` are service-only cross-firm maintenance RPCs; recipient, task, membership, preference, and receipt operations within delivery are explicitly tenant scoped. No new service-role constructor site outside the established job module was added. The reminder scan includes eligible overdue tasks, routes submitted work to the reviewer, and excludes unresolved owners and blocked/attention work. In-app notices remain when email is disabled.

Unique event keys prevent duplicate feed/audit events; row leases and a persisted email payload/provider key protect delivery retries. Uncertain attempts stop automatic recovery after 23 hours, before the provider's [24-hour idempotency window](https://resend.com/docs/dashboard/emails/idempotency-keys). The bell exposes `needs_attention` as unconfirmed email delivery. Operators must inspect the provider receipt before any manual remediation; do not clear a receipt or generate a replacement key blindly. Failed sends otherwise recover after the five-minute lease expires. No test email or production migration was sent/applied in this session.

## Client proposals (migration 00051)

A proposal is written for a prospect who has no family record, so none of the student-assignment scoping applies to it. Access is decided in one place, `proposalAccessAllowed` (`src/lib/auth/authorize.ts`, locked by `tests/unit/proposals.test.ts`): only client-management staff (`manage_clients` — owners, admins, counselors) touch proposals; owners and admins reach every proposal in the firm, a counselor only the ones they wrote. Read-only staff, coaches, tutors, and both portal roles are denied. Every staff action and the detail query resolve the row through `requireProposalAccess`, and the list query applies the same rule in its `WHERE`, so fetch-by-UUID never reaches further than the list. RLS (`proposals_staff_access`) backstops tenancy and the staff/portal split; the author rule is app-layer, like the other fine-grained rules above.

There is deliberately no portal surface and no `visibility_scope` column. The prospect reaches their own proposal only through its token; once they are a client, the accepted terms live in the service agreement they sign, which the family portal already shows. Students never see pricing (the same decision as billing). Proposal audit events name a prospect and a price, so `getRecentActivity` shows them only to staff who could open that proposal (each event carries the author's id).

The public page binds a SHA-256 fingerprint of the terms on screen into its approve action; the action recomputes it from the current row and refuses a mismatch, then writes a conditional update keyed on status and `updated_at`. A proposal edited while the client had it open therefore cannot be approved sight unseen, and a concurrent edit, withdrawal, or second approval matches zero rows. Approval is intentionally light (typed name + confirmation): the binding act is the service agreement created from the proposal, which runs the full e-signature flow.

Creating that agreement adds no new privileged path. `sendAgreementFromProposal` runs the same `issueAgreement` core as the Send-agreement form (family access check, recipient resolution, snapshot + hash, installments, signing link). A new household is provisioned by calling the existing `createFamily` / `addFamilyMember` / `createStudent` actions, each of which re-authorizes — so client intake stays an owner/admin action (fix plan 7.1) and the only service-role use is the already-allowlisted placeholder-contact insert in `families.ts`. The service-role paths are the token loader and approve/reject actions listed above.

Proposal rejection (migration 00052) uses the same bound terms fingerprint and conditional status/version update as approval. Feedback is required, capped at 5,000 characters, and rendered as escaped text. A rejected link remains readable as confirmation; approval and conversion are disabled. Staff can duplicate the proposal for revision or withdraw it to revoke the link. The author receives an in-app notification and email; students and portal users retain no proposal access.

## Annual college prompt reviews (00054)

Global college prompt sets remain read-only. Firms may create their own draft
revisions; active editorial staff can save them and only owners/admins can
publish. Invoker RPCs validate the real actor and firm, while RLS and triggers
also guard direct REST writes. Published requirements and responses are
immutable to app users; publication archives only the firm's previous release.
Portal requirements resolve only the firm's published revision or shared
baseline, never a draft or another firm's rows.

Private source-review evidence lives in `college_prompt_review_evidence`, with
its own `firm_id`, composite parent/firm foreign key and staff-only RLS. It is
not a column on the portal-readable publication. Explicit portal projections
also omit review authors/evidence. No new service-role client call site exists.
Assigned essays keep their source snapshot, audience, writing, status and
versions when requirements change. A stable school/year/question key prevents
publication from duplicating an existing assignment.
# Final application review packets

Migration 00061 adds `application_review_packets` with tenant RLS, immutable
submission-material snapshots and guarded actor-specific approval/sharing writes.
The student and counselor approve independently. Parent access requires student
packet consent and matching, currently family-visible writing for every source
essay; no version commentary, feedback, story sources or interview answers are
copied into a packet. Direct downloads repeat authorization and use private
no-store responses. Queries/actions use the existing `getDb()` path and repeat
assignment/audience checks even with the local service fallback.

The new student application-update policy is constrained by a trigger to the
approved packet submission transaction. It does not grant student edits to
rounds, checklists, decisions, college associations or other application fields.
All new functions are security invoker with fixed search paths and no anonymous
execution. There are no new service-role call sites or security-definer helpers.
See [APPLICATION_FINAL_REVIEW.md](APPLICATION_FINAL_REVIEW.md) and the SQL/browser
isolation and race tests.

The Inngest supplement source check uses the existing background-job client for
a cross-firm, college/year-only demand query. The registered destinations are
fixed HTTPS URLs. Fetches reject redirects and send no student or firm data.
Only staff can read staged material. Publication uses the firm review workflow.

## Essay feedback replies and essay notices (migration 00072)

Replies reuse `essay_feedback` and its existing restrictive tenant, coaching and
AI-citation policies; the new `parent_feedback_id` column adds no policy. The
insert/update guard checks thread structure for every writer, including the
service role: a reply answers a top-level, unresolved comment on the same essay
and version, carries no quote or coaching citation, and cannot be re-parented.
Parents can neither read nor write a thread. `write_essay` keeps its checks and
grants; only the status of a submission withdrawn by the student changed.

`send-essay-activity-notification` runs in the allowlisted Inngest job module
with the service-role client because it has no user session and must read the
other side's account, role and email preference. It trusts only identifiers from
the event, re-reads the essay, feedback and actor scoped to the event's firm,
tells a student only about an essay shared with them, and notifies only active
members on the correct side (the student, or the student's assigned staff).
Parents are never recipients. No service-role call site was added elsewhere.
See [STUDENT_ESSAY_WORKSPACE.md](STUDENT_ESSAY_WORKSPACE.md).

## Student list actions (migrations 00079, 00080)

A student manages the pool of colleges they are exploring without waiting
for approval (product decision, Dec 2026).

- **Own order (00079).** `student_saved_colleges.list_position` holds the
  student's order for their list on their private save row. It shares that
  row's owner policy; staff, parents and other firms cannot read or write it,
  and it never changes `student_colleges.sort_order`. Action:
  `saveCollegeOrder` (`src/lib/actions/saved-colleges.ts`).
- **Add a college, start an application (00080).** `student_colleges` and
  `applications` stay staff-write under RLS. The only student write paths are
  two `SECURITY DEFINER` functions, `student_add_college` and
  `student_start_application`. Each re-checks the caller's identity (the
  request's own role: the service client is trusted to pass the signed-in
  user, anyone else must be the actor), an active `student` membership in
  the firm, and the link to the student record, then writes only fixed
  values: an added college is `unclassified` and `researching`; an
  application is `not_started` with an `estimate` deadline. Parents, staff,
  other students and other firms are refused. Actions: `addCollegeToMyList`
  (`src/lib/actions/student-list.ts`) and `startMyApplication`
  (`src/lib/actions/applications.ts`), both behind `requireOwnStudent`. The
  counselor is notified of each (`src/lib/notifications/student-list.ts`).
- **No prompts on the student's authority.** Required supplements are still
  assigned only by staff. A college or application the student creates
  starts with no writing assigned; the counselor assigns it.
- **Staff list actions are now authorized.** `updateStudentCollege`,
  `removeStudentCollege` and `reorderStudentColleges` checked only `firm_id`.
  They now require a staff role and access to each entry's student.

- **Tick a checklist item (00081).** On My Applications a student may mark
  their own checklist items done or not done. `student_set_checklist_item`
  (`SECURITY DEFINER`, same identity check) changes one existing item's
  `done` flag and nothing else: not labels, the set of items, stage,
  deadline or submission. It refuses once the application has left the open
  stages or carries a submission date. Staff keep `updateApplicationChecklist`
  and may change any item back. Action: `updateMyChecklistItem`
  (`src/lib/actions/applications.ts`), behind `requireOwnStudent`.

Isolation: `web/supabase/tests/student-list-actions.sql` and the order
checks in `web/supabase/tests/college-suggestions.sql` (CI migrations job);
`web/tests/unit/student-list-actions.test.ts` and
`web/tests/unit/saved-colleges.test.ts`.

## Official college sources

The Inngest job in `web/src/lib/queue/functions.ts` uses the existing service-role allowance to maintain global public observations in `college_source_checks`. It has no user session. Its inputs are fixed campus URLs and previous check times. It sends no student, counselor or firm data to universities. It cannot follow redirects or use form-supplied URLs. It stores only configured claims, short evidence excerpts, check metadata and bounded issue messages.

Migration 00082 enables RLS on both tables. Owners, admins and counselors can inspect checks and their own firm's decisions. Only `review_college_source` writes a firm decision, checking active membership, identity, source revision and previous review ID. `published_college_sources` checks active membership and provides keys, version digests and dates only. These functions use fixed search paths and explicit grants. Neither portal receives reviewer identities, raw check text, review status or issues. Application requests use the user-scoped database client. The [refresh guide](COLLEGE_SOURCES.md) describes versioning and withdrawal.

Phase 10B extends the same scheduled job with a separate discovery path. Its service-only priority function aggregates active lists and returns only ordered public campus IDs. The worker reads no student records directly. Only pinned campus homepages and approved public subdomains are eligible. Every redirect is checked. The model receives bounded public text and catalog fields, has no tools and cannot select a URL. The worker treats all page and model text as untrusted. Raw pages, model responses, provider exceptions and student data stay out of workflow step results. Only validated short excerpts, summaries, campus facts, digests and counters are retained.

Migration 00083 protects `college_discovery_runs` with RLS. The service role can claim and complete slots. Only active owner, admin and counselor roles can read the shared run history in the app. The database prevents automated verification of any discovered claim. `published_discovered_sources` checks active membership and an exact, current firm approval. It returns only public citation details with the check date and version. The app independently checks the pinned campus, URL, version, freshness and edition. The same firm review procedure and concurrency checks apply to both source types.

## University ranking announcements

Migration 00084 extends the firm review system. The scheduled `refresh-college-rankings` job in `web/src/lib/queue/functions.ts` uses the Inngest service-role allowance. This global catalog job has no user session. It records only public observations and aggregate run counters. The existing priority function returns campus IDs only. No prompts contain student records, user identifiers, firm decisions or uploaded files.

The `college_ranking_runs` table follows the RLS and restricted grants of `college_discovery_runs`. Ranking claims require the ranking namespace, structured details, an evidence digest and explicit approval of the current revision. Both earlier publication functions exclude ranking rows. `published_college_ranking_links` rechecks membership, firm approval, revision and freshness. It returns only identifiers, URL, check time, provider, edition and a controlled topic. The app revalidates the pinned campus and canonical URL before rendering. Staff-only values, passages and model labels never enter the portal projection or the matcher. See `web/supabase/tests/college-ranking-sources.sql` and the disposable source scenario in `student-interview.spec.ts`.

### Shared discovery controls (00086)

The Inngest dispatcher uses the existing service-role job allowance for global schedule, request and run records. A scheduled job has no member session. It receives public campus identifiers and reserved slots only. Direct page and model content stays inside the worker. Bounded URL diagnostics and static reasons are available to source reviewers. No student information, provider responses, session data or raw exceptions belong in the logs.

Settings and manual searches use the user-scoped database client and RPCs with explicit membership, operator firm and role checks. An operator must be an active owner or admin of the assigned firm. Only database administrators can designate that firm. Neither publication permissions nor the portal projections have changed. The separate manual quota is reserved under a per-feed lock before the worker starts. Both scheduled and manual reservations have database uniqueness constraints.
