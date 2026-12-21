# Common Data Set class sizes and first-year aid

The 2026-12-21 refresh covers 529 of 1,400 catalog campuses. Of those, 493 have class sizes, 378 have aid and 342 have both. These are independent measures and may come from different editions. The [snapshot](../web/src/lib/colleges/cds-data.json) stays on the server. Only the approved campus facts and fit reasons for the current view are rendered. No student records, API requests at page load, database migrations or new permissions are involved.

Common Data Set extracts from [Quadfile](https://www.quadfile.org), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Figures as published in each school's Common Data Set. Counselworks filtered the records, checked counts, normalized units, rounded grant averages to whole dollars and calculated section percentages. The license applies to the structured extracts. This repository does not distribute the schools' documents. See [Quadfile's reuse guidance](https://www.quadfile.org/about), [public API](https://www.quadfile.org/api) and [reviewed history](https://github.com/bolewood/quadfile/blob/a3272d50267fc4f38c56748360c04d83095f5692/web/src/data/cds-history.json).

## Selection and validation

- Match active, published institutional filings to the catalog by exact IPEDS UNITID (scorecard_id). Skip ambiguous campus editions, failed or flagged extractions and sub-institutional filings. Take the newest supported valid report independently for each topic from 2024–25 through 2026–27. Never pool campuses, seasons, reports or populations. Withhold missing measures. Each result links to its edition.
- For I3, require all seven undergraduate class section counts and their positive total to reconcile. Read I.301–308 only. Labs and other subsections are separate. Blanks do not count as zeros. Where reviewed history exists, require agreement with its reporting period, review status, share and counts. A changed source digest requires agreement across every bin in both copies. An unreviewed distribution must pass the same count and total checks. Each section counts once regardless of enrollment.
- For H2 and H2A use first-time, full-time first-year figures only. Require a valid H2a, c, d, e, h count chain. Compare the cohort size to C1 total enrollment in the same or prior edition within 10% to catch shifted columns. C1 includes part-time entrants, so this check only screens for implausible counts. The enrolled field is C.119 for 2024–25 and C.118 for later forms. Ignore unreliable H1 checkbox extractions. Label the CDS edition and explain that the aid may be estimated or reflect a prior year. Only a direct review supplies an explicit aid year.
- H2i measures average demonstrated need met among need-based aid recipients. It may include loans and work-study. H2k averages need-based grants for recipients. H2A n and o describe institutional non-need awards to students without demonstrated need, excluding athletic awards and tuition benefits. H14 separately identifies academics as a criterion. These groups cannot establish a student's eligibility or award.
- [Direct reviews](../web/scripts/cds/reviewed.json) for Emory, UF main, Florida State and Miami include the official source, date and table references. Official reports take precedence within an edition. Record I3 counts from 2–9 through 100+ in order, then the separately printed total. The firstYear array is H2 a, c, d, e, h, i (fraction), k and H2A n, o. Check H1 and H14 on the original form. UF and FSU's 2025–26 reports use final 2024–25 aid. Emory and Miami use estimated 2025–26 aid.

## Matching rules

The v3 scorer uses the existing interview weights once per question. These are Counselworks screening choices, independent of publisher rankings. No CDS measure excludes a college.

- More than half of sections under 20 supports a soft preference for small classes. For a required discussion format, keep faculty access open. A mix requires at least 20% under 20 and at least 5% with 50 or more. Compare raw counts before rounding. A student comfortable with large lectures has no size constraint. An inconclusive distribution receives zero points.
- A reported 100% average need met can support a preference for substantial aid. Other verified averages accompany a positive net price signal below $20,000 or a neutral check. When no usable need-met average exists, keep the existing net price logic. Count the question only once. Individual aid requirements always remain open.
- For a merit preference, require both a positive H2A recipient count and the H14 non-need academics indicator. A required scholarship still needs an eligibility check. No inference is made from a missing or zero value.

## Refresh and verification

Run from `web/` with Python 3.9 or newer. Use the published read-only Quadfile key from its API page in the environment variable `QUADFILE_ANON_KEY`. Keep inputs outside Git. The live API changes over time, so keep the exact download directory to reproduce a reviewed release.

```sh
python3 -B scripts/cds/fetch.py /tmp/counselworks-cds-next
python3 -B scripts/cds/build.py /tmp/counselworks-cds-next
python3 -B scripts/cds/build.py /tmp/counselworks-cds-next --check
python3 -B -m unittest discover -s scripts/cds
```

The download directory must be new. The default build is a dry run. A failed comparison requires review. For each annual refresh, inspect edition definitions, provider rights, history revision and SHA-256, C1 identifier changes, the H1 year selector and H2 populations. Review changes to missing campuses, source URLs, both class distribution tails and grant outliers against published reports. Update the supported editions and pins only after review. For corrections, update the affected direct reviews or remove disputed data. Use `--write` instead of `--check` to generate a new candidate and repeat the check. Review the diff, update expected counts, run lint, type checks and unit tests, and confirm the Emory profile, comparisons, counselor recommendations and shared workspaces in preview. Publish through the normal pull request workflow.
