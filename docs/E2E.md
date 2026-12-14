# Golden-Path E2E — Setup & Runbook

The golden-path suite (`web/tests/e2e/golden-path.spec.ts`, fix plan 7.10) is
the live regression gate: one serial scenario driving owner → counselor →
student → two parents through the full client journey in a real browser,
against a real database and real Clerk dev-instance sessions.

**Without configuration the suite self-skips** (and CI's `e2e` job doesn't
run), so `npm run test:e2e` stays green everywhere until the pieces below
exist.

**Currently manual-only in CI (since 2026-12-14).** The `e2e` job runs only
when the CI workflow is started by hand from the Actions tab ("Run workflow"),
not on pushes or pull requests. This was switched at the owner's request while
no live students or families use the service; remove the `event_name`
condition on the job in `.github/workflows/ci.yml` to gate changes again.

## How auth works (no UI scraping, no emails)

- `tests/e2e/global-setup.ts` calls `clerkSetup()` (@clerk/testing) to mint a
  testing token from the Clerk **development** instance keys.
- Personas are provisioned idempotently through the Clerk Backend API
  (`ensureClerkUser`) using `+clerk_test` addresses (Clerk test identities:
  no real email traffic), then signed in with ticket-based `clerk.signIn`.
- The two staff logins are pre-staged in the database as claimable
  `invited_` placeholders (`web/supabase/seed/e2e-users.sql`); the student
  and parents are invited *during the scenario* and claimed by the app's
  email-match path on first sign-in — the same path a real invitee takes.
- The dev instance hard-caps at 100 users and each run creates test identities.
  CI sets `E2E_SKIP_STALE_CLEANUP=1` so it does not delete accounts created by
  other runs. If the quota is reached, identify specific completed test accounts
  and obtain authorization before removing them; stable staff logins are retained.
- Stripe (fix plan 12.4): CI maps `E2E_STRIPE_SECRET_KEY` /
  `E2E_STRIPE_PUBLISHABLE_KEY` (test-mode keys of the "CounselWorks"
  sandbox) into `STRIPE_SECRET_KEY` / `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
  The connect spec creates one real test connected account per run, tagged
  with the fixture firm id; golden-path step 4 additionally manufactures a
  charges-enabled account via the test-token recipe and pays through real
  Stripe-hosted Checkout. Webhooks reach the app through
  `stripe listen --forward-connect-to` (the CLI's signing secret is
  exported as `STRIPE_WEBHOOK_SECRET` before the app starts). CI preserves
  existing test accounts; cleanup requires separate authorization. The payments
  specs and step 4 skip when the key is absent.

## One-time configuration (owner action items)

1. **Clerk development instance** (never production):
   - Note its **publishable key** and **secret key**.
   - No manual test users needed — the suite creates them via the Backend
     API. Make sure email/password+email-code sign-in is enabled (default).
2. **Resend**: an API key whose account has a **verified sending domain**
   (invite sends to arbitrary run-unique addresses fail on unverified
   accounts, and the invite actions surface that as a user-facing error).
   Set `RESEND_FROM_ADDRESS` to an address on that domain.
3. **Local runs** — put in `web/.env.e2e` (or export). `playwright.config.ts`
   loads that file automatically; anything already exported wins over it, and
   the file is gitignored so the real keys below can't be committed:
   ```bash
   E2E_BASE_URL=http://localhost:3000        # app under test
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_…
   CLERK_SECRET_KEY=sk_test_…
   RESEND_API_KEY=re_…
   RESEND_FROM_ADDRESS="CounselWorks <noreply@yourverifieddomain>"
   # optional overrides (defaults shown)
   E2E_OWNER_EMAIL=e2e-owner+clerk_test@example.com        # must match e2e-users.sql
   E2E_COUNSELOR_EMAIL=e2e-counselor+clerk_test@example.com
   E2E_INVITE_EMAIL_DOMAIN=example.com
   ```
   The app itself needs its usual env plus the SAME Clerk dev keys, and its
   database must have all migrations, `supabase/seed/seed.sql`,
   `supabase/seed/test-fixtures.sql`, and `supabase/seed/e2e-users.sql`
   applied. Easiest local path: `supabase start && supabase db reset` from
   `web/` (config.toml wires all three seeds), point the app at the local
   stack, `npm run dev`, then `npm run test:e2e`.
4. **CI (GitHub → repo Settings)**:
   - Secrets: `E2E_CLERK_PUBLISHABLE_KEY`, `E2E_CLERK_SECRET_KEY`,
     `E2E_RESEND_API_KEY`.
   - Variables: `E2E_ENABLED=true` (this switches the `e2e` job on),
     `E2E_RESEND_FROM_ADDRESS`, optionally `E2E_INVITE_EMAIL_DOMAIN`.
   - The job boots a local Supabase stack (`supabase db reset` applies every
     migration + all three seeds), builds and starts the app, runs the
     Inngest dev server for background jobs, and runs the suite headless.
   - The job sets `E2E_REQUIRE_LIVE=true`, so a missing or misnamed secret
     fails the build instead of self-skipping to a false green. Anywhere else
     (including the `quality` job) the suite still skips quietly.

## Semantics & known deviations

- The suite generates run-unique names/emails, so it can re-run against the
  same database without cleanup.
- Step 7 asserts the in-app message exchange; the Resend notification email
  is not observable from a browser.
- Step 10 exercises the essay review-status loop; the AI coach review
  (Anthropic API) is deliberately out of the gate to keep CI deterministic.
- Step 12 asserts route-level denials; row-level isolation is enforced by
  `supabase/tests/isolation.sql` + `tests/unit/authorize.test.ts` in the
  same pipeline.
- `SUPABASE_USER_SCOPED_DB` stays unset against the local stack (no Clerk
  third-party-auth config there); the app-layer authorization module is the
  enforcement under test, RLS is covered by the isolation suite.

## Workflow Phase E acceptance still required

`task-notifications.sql` runs transactional and authorization checks in the migration job. Unit tests exercise the actual reminder handler with an injected timer and fake transport; this does not prove Inngest cron delivery. The golden path now checks consolidated publication and reviewer/changes-requested task links. Without Clerk test keys these browser checks skip.

Before release, start the configured disposable app/Supabase/Inngest environment with fictional counselor, student, selected parent and second parent. Observe an actual scheduled `workflow-deadline-reminders` execution (including an overdue owner task and a submitted reviewer task), then verify feed delivery and test-provider receipts. Repeat execution within the same firm day and confirm one notice/receipt per recipient/task. Disable task email and verify the in-app notice still appears. Revoke audience or membership before the drain and verify no email is sent. Exercise assignment → submission → changes → resubmission → approval and confirm the next action/person only includes currently visible work. Use test recipients exclusively; do not run these checks on production records. Record scheduler execution IDs and persona outcomes before marking the Phase E live gate complete.


## UX1 preserved-review acceptance

`E2E_UX_REVIEW=1 npm run test:e2e -- ux1-review.spec.ts` runs four read-only checks
against the existing fictional UX review identities documented in
`UX_UI_IMPLEMENTATION_PLAN.md`. It requires the localhost review database: Olivia,
Carl, Sam, and Paula's `cw-ux-*+clerk_test@example.com` accounts; the four active staff
memberships (including the two E2E staff); Sam's Junior Year Anchors tasks; and Paula's
already-completed budget task. It does not provision/reset fixtures or mutate their
roles/task states. Without the opt-in it skips, since CI's fresh database does not
have these review records. The regular golden-path step 8a carries UX1 checks using
its own run-created clients instead.

September 9 UX1 run: all four targeted checks passed. The full suite passed booking
after its timezone selector was changed to a supported zone, but upload failed at
Inngest event publication: local app lacks `INNGEST_EVENT_KEY`/a dev server. Run the
local Inngest stack with the matching app `INNGEST_DEV=1` configuration before
retrying the full gate. Do not use dev mode in deployment or count the skipped
Stripe checks as passes. No Resend transport is configured in this review environment.

## UX2 responsive acceptance

`E2E_UX_REVIEW=1 npm run test:e2e -- ux1-review.spec.ts ux2-responsive.spec.ts`
runs the preserved-fixture role checks plus four responsive checks. UX2 covers owner
and counselor student overview/tasks at 390, 768, 1024, 1057, and 1366 px with
navigation preferences; student and parent task details/dashboards at 390/1366;
keyboard section overflow and task opening; task sorting; and scoped axe checks.
Long names/large balances are temporary DOM text replacements only. No fixture
records are changed by these specs. Screenshots are written to the ignored
`web/test-results/ux2-responsive-*/` directories and overwritten on the next run.
The normal golden-path step 8a includes narrow embedded-task checks but still
depends on earlier upload/Inngest setup. See the UX2 implementation record for
actual run results and the remaining billing-layout limitation.

September 9 UX2 final build: all eight UX1/UX2 checks passed. Full opt-in suite:
18 passed, 1 failed at upload/Inngest, 3 skipped, 11 not run. Both responsive
roster selectors and booking passed; downstream golden-path step 8a was not run.

## UX3 task semantics acceptance

`E2E_UX_REVIEW=1 npm run test:e2e -- ux3-tasks.spec.ts` uses the preserved local
review identities plus temporary tasks/workflow rows identified by generated UUIDs.
Its localhost guard prevents running fixture writes against remote Supabase. The
three live journeys cover status filters, review count and permissions, personal
versus waiting counts, weekly workflow destination, staff recovery, canonical
message links, hidden context denial, and parent navigation. Cleanup removes only
this run's generated rows, including recovered tasks; original review data stays
intact. No messages are sent by this spec. Normal golden-path step 8a also carries
status/ownership checks, and still depends on prior upload/Inngest setup. See the
UX3 phase record for final run counts and remaining release gates.

September 10 UX3 final full run: **21 passed, 1 failed (upload/Inngest),
3 skipped, 11 not run**. All eleven UX1–UX3 live checks and staff axe passed.
Booking uses the slot's pressed-state button and verifies a time plus timezone
label, preserving date-specific daylight-saving abbreviations.

For preserved-account local UX review, set `E2E_SKIP_STALE_CLEANUP=1` to skip the global setup deletions of stale Clerk users and Stripe test accounts. Real development authentication and test-specific local fixture cleanup still run. This flag does not bypass authorization.

## UX5–UX6 integrated local acceptance

Use the preserved review identities and a localhost Supabase/app. Do not reset the
review database or enable external stale-account cleanup. Build the app, then run
these commands from `web/` in separate terminals (reuse existing processes):

```sh
INNGEST_DEV=1 npm run start -- --hostname localhost
npx inngest-cli@latest dev --host 127.0.0.1 --no-discovery -u http://localhost:3000/api/inngest
E2E_SKIP_STALE_CLEANUP=1 E2E_UX_REVIEW=1 npm run test:e2e
```

`ux5-family.spec.ts` covers owner/counselor personal settings, parent billing and
preferences, a temporary second child, selected-parent-only completion, and actual
booking conflict recovery. It restores saved fictional preferences/availability
and removes the exact generated task, child, and meetings. `ux6-integrated.spec.ts`
applies a temporary three-step plan through the counselor UI, links an essay,
requests a revision, accepts resubmission, and follows/completes the dependent next
step. Both parents can read shared work without access to the student-only essay
or private staff step. Generated workflow/task/essay records are cleaned up.

These suites use actual Clerk development sessions and existing app actions;
service credentials are used only for local fixture setup, inspection, and cleanup.
They require `E2E_UX_REVIEW=1` and fail closed on non-local fixture URLs. Screenshots
are written under `web/test-results/` for the tested viewport sizes. Logs/traces can
contain development authentication material: keep them local and out of Git.

Keep Resend unconfigured for the UX layout/booking checks so no delivery occurs.
A running Inngest dev server allows document event publication; passing upload and
review UI assertions does not prove document AI processing or actual scheduled
email delivery. Stripe's three configured-test skips remain separate release gates.
See the [UX6 implementation record](UX_UI_IMPLEMENTATION_PLAN.md#ux6-implementation-record--september-11-2026)
for the final run counts, actual journeys, and release limitations.

September 11 final UX6 run: **51 passed, 3 skipped, zero failures or unreached tests**. All 29 UX role checks and the complete non-Stripe golden path passed on the final build. The three skips are Stripe Connect and payment checks; actual email delivery and document AI processing remain unverified.


## Connected college workspace acceptance

`college-workspace.spec.ts` uses the preserved fictional review identities and
local Supabase. It creates its own fictional catalog entry and prompt set for the
student's actual class year, then drives the real counselor add/assign/start
controls, student save/submit actions, counselor approval and sharing, and parent
read-only access. It checks missing private resources, another household in the
same firm, a 200-character limit, duplicate prevention, source snapshots, mobile
overflow, and scoped axe checks. Only its generated records are cleaned up.
No email is sent and global stale-account cleanup stays disabled.

From `web/`, with the local app already running and `.env.local` configured:

```sh
E2E_SKIP_STALE_CLEANUP=1 E2E_UX_REVIEW=1 E2E_REQUIRE_LIVE=true E2E_BASE_URL=http://localhost:3000 \
  node --env-file=.env.local node_modules/@playwright/test/cli.js test college-workspace.spec.ts
```

The normal golden path also checks library coverage, wrong-year exclusion,
college/application navigation in both portals, linking an essay to its college,
and retaining the student's writing privacy after finalization. The migration CI
job runs `college-workspace.sql` and `college-application-race.py` alongside the
existing library and RLS tests. The race script fails closed unless pointed at a
localhost database named `*_test` or `cw_connected_*`.

The shared sign-in helper uses the browser's current Clerk session JWT on
requests to the same localhost app when using development keys. This avoids
the reported [Clerk development-cookie rewrite race](https://github.com/clerk/javascript/issues/10411),
observed in CI as `dev-browser-missing` on an authenticated RSC refresh. The
header is never attached to Stripe, Clerk, other external origins, production
keys, or signed-out requests. Role/household authorization and anonymous-route
checks still run against real Clerk identities. No write is replayed.

November 12 final production-build acceptance: **56 passed, 3 Stripe skips,
zero failures or unreached tests**. Includes all four connected-workspace
journeys, the extended golden path, staff accessibility, and every existing UX
role/responsive check. Type-check, zero-warning lint, 315 unit tests, six SQL
suites and 12 concurrent application starts also pass. See the
[implementation record](COLLEGE_PROMPT_LIBRARY.md#acceptance-record) for coverage
and release limitations.


## Client proposals

`proposals.spec.ts` runs with the regular suite (same Clerk test-auth contract as the golden path; it self-skips without it) and uses only the stable E2E staff logins in fixture firm Alpha plus a never-signed-in browser for the prospect — it creates no Clerk users. Five serial scenarios: a counselor builds, previews, and emails a proposal (discount, deposit + monthly plan, test prep, list search); the prospect reads it from the link, an edit made meanwhile is refused at approval and repainted, then approved; an owner creates the service agreement for a new household and the accepted terms and schedule appear on the signing page; voiding that agreement returns the proposal to Approved and the next one reuses the household; and proposals stay private to their author and owners, with custom and half/half schedules, off-line approval, withdraw (dead link), and draft deletion. It authors its own agreement template, so it depends on no other spec. Data is run-unique and is not cleaned up, like the golden path.

It does not assert email delivery: a failed send is reported in the UI rather than failing the action, so the spec passes with or without a Resend key. The public page is axe-scanned in the spec; `/proposals` and `/proposals/new` are in `a11y.spec.ts`. Golden-path step 14 additionally asserts that neither portal role can reach `/proposals`.

From `web/`, against a running local app:

```sh
E2E_SKIP_STALE_CLEANUP=1 E2E_REQUIRE_LIVE=true E2E_BASE_URL=http://localhost:3000 \
  node --env-file=.env.local node_modules/@playwright/test/cli.js test proposals.spec.ts
```

# Reusing development identities in clean CI databases

CI sets `E2E_GOLDEN_IDENTITY_SUFFIX`, `E2E_INTERVIEW_SUFFIX` and
`E2E_WELCOME_IDENTITY_SUFFIX` to reuse its eight
dedicated Clerk development identities and their stable profile names. Household
and work-item IDs/names remain unique,
and every hosted job starts with a clean database. This avoids filling the
external development-user quota on every PR and release run. Global stale-account
cleanup remains disabled; these settings do not delete external users.
The setup helper aligns names only for designated `+clerk_test` accounts under
development keys, so invitation claims and attendee labels use the same fixture.

The interview suite cleans up its own local database records and can reuse its
suffix for focused local reruns. The golden-path and welcome suites preserve their
local business records, so reuse those overrides only with a clean database.
Leave them unset for normal runs against a persistent development database.

## Shared student context and interview AI

`student-ai.spec.ts` uses the existing interview test identities, a local app and
local Supabase. Start the app with `ANTHROPIC_API_KEY=local-contract-fixture` and
`ANTHROPIC_BASE_URL=http://127.0.0.1:4319`; pass that same base URL to Playwright.
The spec starts a loopback HTTP provider fixture on port 4319. Do not use these
settings in production. CI supplies them only in its disposable browser job.

The ten journeys cover student question exploration, counselor follow-up,
story confirmation/family sharing, narrative creation, strategy review/parent
consent, separate parent context, withdrawal, provider failure, changes during
generation, and narrow-screen accessibility. Explicit context-gap checks cover
cited source previews, student-authored responses, reviewed questions with
independent respondent sharing, no gap-to-story/strategy saves, preserved earlier
work, and withdrawal during generation. The real SDK parses structured
responses, but the fixture does not evaluate live-model output quality. No real
student data or model requests are sent. The SQL job independently exercises RLS
and mutation guards with authenticated and anonymous database roles.
