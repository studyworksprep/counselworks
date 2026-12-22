# Official university research

Phase 10 starts with 24 public university pages across Emory, Miami, Florida and Florida State. Each page supports a specific claim about an undergraduate major, entry policy, campus activity or scholarship. These 24 pages are curated. Phase 10B adds a separate queue of proposed findings from official pages. A general web search or a link that someone puts in an interview cannot add a claim.

## For counselors

Go to **College Planning → Sources**. Filter by campus and compare each summary with the linked page and matched passage. **Approve** shares the finding within your firm. **Hide** withdraws it for your firm, including any matching benefit. The review page shows the last check and review dates. An approval from an older revision cannot apply to changed evidence. A hold stays in place through a change until someone approves the new evidence.

| Evidence | Treatment |
| --- | --- |
| Confirmed bachelor’s program already reported in IPEDS | Show the extra source. Preserve the original score and IPEDS attribution. |
| Confirmed bachelor’s program with no exact IPEDS match | Require approval before using the official title in search, similar colleges and scoring. Give that choice its ordinary share of the field score. |
| Campus activity | Show the matching passage’s summary in research. An activity alone cannot establish social fit. |
| Admission policy, prerequisites or scholarship | Require approval before display. Entry rules stay in research. An award listing cannot predict eligibility or the aid a student will receive. |
| Changed wording, ambiguous passage, unavailable page or expired check | Withhold the finding. Counselors can inspect the issue or hide the claim. Publication requires a successful check. |

Students see **From the university** on college profiles. Comparisons, counselor recommendations and the shared application workspace offer the same material in a disclosure. Each fact links to its source and shows the check date and academic year where stated. A blank year means the page did not state an edition. No additional badges or entry requirements appear on Explore cards. A program can resolve the major and defer entry details, including when a student selected several fields. Other unconfirmed fields stay open.

## Refresh and release

1. Apply migration `00082_college_source_checks.sql` before releasing the code. It creates global observations and firm decisions without changing student records. Test it with the two-firm fixtures and `supabase/tests/college-source-checks.sql`.
2. Deploy the app and confirm the **refresh-college-sources** function registers on the existing Inngest endpoint. The job runs at 05:17 UTC each day. Run the function once from Inngest for immediate initial coverage or let the first scheduled run populate it. Checks of existing citations run without a provider key or model.
3. Check the **Sources** page for the latest check dates and each campus. Confirm a known program source on a student profile and keep entry and scholarship information under review until approved. The first check may be pending until the scheduler runs.
4. New and revised entries are due on the next run. Healthy pages are due after seven days. Changed and unavailable pages retry after one day. Dates more than 30 days old never count as current. A dated catalog uses July 1 through June 30 as its academic year. Remove expired editions or update the citation for the new catalog. Undated pages must still pass the weekly checks.

The job runs serially across the curated sources. It requests a fixed campus HTTPS URL with a 12-second timeout, no redirects, no credentials and a 2 MiB decoded HTML limit. It ignores non-content elements, normalizes whitespace, requires one exact occurrence of a short supporting passage and checks the surrounding 90 characters on each side against a reviewed digest. Dated sources must still display their edition. These checks can detect changes near a claim. They cannot detect every contradictory statement elsewhere on the site. Use **Hide** if a broader review finds a conflict.

The version includes the citation, text, reviewed context and whether IPEDS already supports the major. If any changes, earlier checks stop appearing. Publication uses the current firm's approved version and the configured campus. The two request-scoped publication lookups run alongside the catalog read. The application continues with IPEDS if this optional feed fails. No university request is made on a student page.

## Add or renew a page

- In `web/src/lib/colleges/official`, confirm the campus UNITID, undergraduate scope, allowed domain, retrieval rules and canonical public URL. Keep one stable ID and one URL per fact. Use the structured field ID only for a defined major or related entry rule. Record the academic year only when stated. Write a short paraphrase supported by a concise, unique excerpt.
- Register the page in the manifest. From `web`, run `CHECK_COLLEGE_SOURCES=1 npm test -- official-source-refresh`. This opt-in network check prints candidate context digests. Inspect the live source before copying a new digest into `context.json`. A failed match cannot be approved by changing the digest alone. Rerun the check to verify the exact page.
- Run lint, type checks and unit tests. Test the review flow in a disposable database. Set `E2E_DISPOSABLE_SOURCES=1` only for a fresh local browser test database. It reserves UF and UCF computer science observations for the signed-in test and suppresses external retrieval during the suite. With `INNGEST_DEV=1` and a development build the worker checks for due pages each minute.
- Keep the curated lookup small. The separate discovery feed pages through all approved records, ordered by source ID.

For rollback, revert the application and disable the scheduled function if still registered. Keep the additive tables and decisions for a later release.

## Phase 10B pilot

The pilot starts with the 250 ranked campuses in the catalog. `web/src/lib/colleges/discovery/campuses.json` pins their UNITIDs and public homepages. Saint Benedict and Saint John’s share csbsju.edu. Both await campus-specific starting points. Check the domains, including system campuses, when changing this list.

Each run takes previously unsearched schools first. The priority query orders them by the number of distinct active students with each college on an active list, across firms. Unlisted schools follow in UNITID order. The worker repeats the least recently attempted campuses after a minimum of 30 UTC days. Empty and failed searches count as attempts. At five attempts a day, the initial 248 take at least 50 days.

### Release and monitor

1. Apply `00083_college_source_discovery.sql` before releasing 10B. Run the source checks and discovery SQL tests against the two-firm fixtures. Deploy and confirm the existing **refresh-college-sources** schedule. No additional cron is needed.
2. Discovery starts paused. To enable it, configure `ANTHROPIC_API_KEY` and set `COLLEGE_DISCOVERY_DAILY_LIMIT` to an integer from 1 through 10 on the worker deployment. Start with one campus, inspect the findings and token counts, then consider five per day. Any other value or a missing key pauses new research. A slot permits at most one model request. Cost varies by page length. The limit applies to call volume. Actual charges depend on token usage.
3. In **College Planning → Sources**, expand **Source discovery** to inspect recent runs and totals. Attempts count distinct campuses. Page and candidate counts accumulate across runs. Filter **AI candidates only** and compare each citation with the full page before approving. Check the proposed matching field for each major. Look for other campuses, graduate programs, restrictions, exceptions and stale awards. Dismiss a questionable finding with **Hide**. A successful observation always requires an explicit firm approval, even with IPEDS support.
4. To pause, set the daily limit to zero and redeploy. Direct rechecks continue. To roll back, revert the app and retain the migration and reviews. The earlier publication function omits discovered rows.

### How a finding reaches a student

The daily job rechecks public citations first. Per run it takes up to 150 weekly rechecks and 30 daily retries, oldest first within each group. The 30-day expiry still applies during a backlog. It then reserves each new research slot in the database before any external call. A repeated invocation cannot reclaim that campus or slot on the same UTC day. A later run marks unfinished attempts older than an hour failed. The run table contains counts, timings, input and output tokens and a status. A failure can occur before a provider reports usage.

The crawler follows eligible public HTML links up to two hops from a pinned homepage. It checks robots instructions, follows only validated campus redirects and limits each search to 20 seconds, 14 requests including robots and redirects, and four usable pages of at most 2 MiB each. Sites that require JavaScript or block the crawler can yield no usable pages. A page can be reachable without supporting a fact.

The model receives the campus name, public field choices, gaps in IPEDS and up to 6,000 normalized characters per page plus the title and explicit edition. Output is capped at 1,800 tokens. The worker accepts at most one claim per URL. It checks that a 3–18 word passage occurs exactly once, validates the field and edition, and records a digest covering the surrounding text. An unchanged page retains the reviewed wording. Changed pages can receive replacement proposals on a later discovery pass. The job checks IPEDS for majors and Common Data Set academic award criteria for scholarship context where available. The latter cannot establish a specific award. Class-size distributions still come from the existing Common Data Set import.

The portal can read a finding only after the user's firm approves that revision. A failed or changed check withholds it. A change to the claim, passage, context or comparison requires fresh approval. A recurring check alone cannot publish a candidate. The university page may contain qualifications outside the excerpt, so human review of the full source remains important.
