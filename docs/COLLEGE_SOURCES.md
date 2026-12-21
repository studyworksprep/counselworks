# Official university research

Phase 10 starts with 24 public university pages across Emory, Miami, Florida and Florida State. Each page supports a specific claim about an undergraduate major, entry policy, campus activity or scholarship. The source list is deliberately curated. A general web search or a link that someone puts in an interview cannot add a claim.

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
2. Deploy the app and confirm the **refresh-college-sources** function registers on the existing Inngest endpoint. The job runs at 05:17 UTC each day. Run the function once from Inngest for immediate initial coverage or let the first scheduled run populate it. No provider key or model is involved.
3. Check the **Sources** page for the latest check dates and each campus. Confirm a known program source on a student profile and keep entry and scholarship information under review until approved. The first check may be pending until the scheduler runs.
4. New and revised entries are due on the next run. Healthy pages are due after seven days. Changed and unavailable pages retry after one day. Dates more than 30 days old never count as current. A dated catalog uses July 1 through June 30 as its academic year. Remove expired editions or update the citation for the new catalog. Undated pages must still pass the weekly checks.

The job runs serially across the listed sources. It requests a fixed campus HTTPS URL with a 12-second timeout, no redirects, no credentials and a 2 MiB decoded HTML limit. It ignores non-content elements, normalizes whitespace, requires one exact occurrence of a short supporting passage and checks the surrounding 90 characters on each side against a reviewed digest. Dated sources must still display their edition. These checks can detect changes near a claim. They cannot detect every contradictory statement elsewhere on the site. Use **Hide** if a broader review finds a conflict.

The version includes the citation, text, reviewed context and whether IPEDS already supports the major. If any changes, earlier checks stop appearing. Publication uses the current firm's approved version and the configured campus. A single request-scoped lookup runs alongside the catalog read. The application continues with IPEDS if this optional feed fails. No university request is made on a student page.

## Add or renew a page

- In `web/src/lib/colleges/official`, confirm the campus UNITID, undergraduate scope, allowed domain, retrieval rules and canonical public URL. Keep one stable ID and one URL per fact. Use the structured field ID only for a defined major or related entry rule. Record the academic year only when stated. Write a short paraphrase supported by a concise, unique excerpt.
- Register the page in the manifest. From `web`, run `CHECK_COLLEGE_SOURCES=1 npm test -- official-source-refresh`. This opt-in network check prints candidate context digests. Inspect the live source before copying a new digest into `context.json`. A failed match cannot be approved by changing the digest alone. Rerun the check to verify the exact page.
- Run lint, type checks and unit tests. Test the review flow in a disposable database. Set `E2E_DISPOSABLE_SOURCES=1` only for a fresh local browser test database. It reserves the UF CS observation for the signed-in test and suppresses external retrieval during the suite. With `INNGEST_DEV=1` and a development build the worker checks for due pages each minute.
- Before large expansion, batch the manifest and page publication keys to stay within the deployment’s PostgREST row limit and Inngest step budget. This release makes one small publication request for four campuses.

For rollback, revert the application and disable the scheduled function if still registered. Keep the additive tables and decisions for a later release.
