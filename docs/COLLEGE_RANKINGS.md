# College rankings and annual review

Phase 8B introduced versioned public snapshots on the server, following the [IPEDS refresh](./IPEDS_REFRESH.md) model. Profiles, comparisons and authorized student, family and staff workspaces read the same campus evidence without live publisher requests.

## Reading the Phase 11 panel

**Rankings and methods** lists the current published results for the campus. **How to read this rank** explains the measure and links to the source table. **Earlier editions** preserves each year’s comparison group. **Look up rankings on publisher sites** surfaces direct links above **Compare ranking methods**, where each publisher’s guide expands separately. The compact workspace shows the same links inside **College rankings and methods**. Side-by-side comparisons show campus results and their methods.

For example, Emory University (UNITID 139658) has one current numeric result in the snapshot. NSF reports $1,283,202,000 in research spending for FY 2025, placing Emory 30th of 934. Its FY 2024 result, 29th of 925, appears in history. Research spending alone cannot establish undergraduate teaching quality. Emory also has five publisher links covering Washington Monthly, U.S. News, Money and two Niche guides, including computer science. Those editions are configured for links and methods only.

Rankings and reputation contribute no [personal fit points](./COLLEGE_DISCOVERY.md#how-personal-fit-works-in-phase-11), even when the student ranks reputation first. The separate legacy U.S. News fields lack a confirmed edition and tie information. They supply neither a result in this panel nor a score bonus in the earlier staff fallback.

## What can be published

[Editions](../web/src/lib/colleges/rankings/editions.json) separates the provider, series, optional six-digit CIP, edition, dates, sources, factor weights and interpretation. Preserve all four identity fields when loading and comparing data.

- **Public** requires a reuse source, attribution, a verified field size and approved data. Include only exact IPEDS UNITIDs. Preserve the original ranks, ties, ranges, estimates and field sizes even when the campus roster is smaller. Results are shown only when a current entry exists. Individual earlier editions can be expanded with their own methods.
- **Link only** supports an editorial explanation and links to a publisher's list and method. It cannot include rank rows. The Niche computer science guide appears only for schools reporting CIP 11.0701. Guide availability makes no claim that a publisher ranked the college.
- Never commit proprietary data files, credentials or contracts. Before adding licensed results, establish permitted audiences, storage, historical retention, display terms, corrections and deletion at expiry. A limited license needs separate restricted storage and access checks. The current public snapshot path only supports data approved for indefinite redistribution. No source contributes to an aggregate rank.

### U.S. News intake

The [third-party scraper](https://github.com/kaijchang/USNews-College-Scraper) illustrates search response fields, including a display rank and ties. The sample lacks a verified edition and exact campus IDs. Keep it out of the import path. A business reputation score cannot substitute for an undergraduate business rank.

Request an edition-specific export or supported feed from the publisher and confirm display rights for students, families and staff. Record the category, program when applicable, display rank or band, ties, cohort size, source and methodology. Resolve campuses to verified UNITIDs before publication. Quarantine ambiguous campuses and missing editions for review. Check corrections during the year and keep expired results out of the current view.

## Current coverage

| Source | Coverage and handling |
| --- | --- |
| [NSF NCSES FY 2025](https://ncses.nsf.gov/surveys/higher-education-research-development/2025) | NSF 27-308, Table 4. 777 of 1,400 catalog colleges, 934 ranked institutions, 33 imputed amounts, 62 ties in the catalog. Measures total research expenditures across disciplines. |
| [NSF NCSES FY 2024](https://ncses.nsf.gov/surveys/higher-education-research-development/2024) | NSF 26-304, Table 4 as originally published. 648 verified catalog colleges, 925 ranked institutions. Original figures only. See [NCSES reuse guidance](https://ncses.nsf.gov/about/contact). |
| [Washington Monthly 2026](https://washingtonmonthly.com/2026-college-guide/) | Dry run of the public workbook matched 1,309 catalog campuses among 1,504 nationally. Five measures across six sheets. Only the methodology guide and publisher links are displayed. |
| U.S. News 2027, Niche 2027 and Money 2026 | Method guides and source links. The U.S. News overview describes the outcome emphasis and category changes. Do not infer unpublished weights. Money uses stars. |

For FY 2025, the original table has no UNITIDs. Validate its entire distribution of dollars and imputation flags against the standard and short survey files. Equal dollar amounts must have the same published rank. Use the survey files for exact campus IDs and skip missing or duplicated IDs. Never assign a system total to a member campus.

The FY 2024 files were revised. The original table and current microdata disagree in size and amounts. For history require a unique amount and imputation pair in each year's data and table, plus matching full names, published short names, survey IDs and campus IDs across both years. This deliberately omits ambiguous results. Keep the original comparison group and flag estimates.

## Check and refresh

From `web/`, use Python 3.9+ with the standard library.

```sh
python3 -B -m unittest discover -s scripts/rankings
python3 -B scripts/rankings/review.py
python3 -B scripts/rankings/import_herd.py --check
python3 -B scripts/rankings/import_herd.py --year 2024 --check
python3 -B scripts/rankings/import_monthly.py /path/outside/checkout/workbook.xlsx
```

The [weekly review](../.github/workflows/ranking-review.yml) runs on Mondays at 14:17 UTC after merge. Check the Actions run for an unsuccessful review. It checks the NSF and Washington Monthly release indexes, upcoming annual review dates and current NSF input hashes and snapshot. It does not scrape commercial lists, auto-publish, or send student data. The workflow also runs the offline Python tests on relevant pull requests. The Washington Monthly workbook stays local. The importer pins the exact workbook URL and digest and reports only aggregate coverage.

1. On a release or correction, review the publisher's methodology, peer groups, permissions and archive policy. Follow the edition links. Confirm publication and verification dates and set the next review date. Never roll a previous weight table into a new edition without checking it.
2. Inspect the original data and review changes before updating digests, file mappings or source checks. For NSF add the new fiscal year to the importer, verify its crosswalk against Table 4 and run a dry run. Generate a separate file with `--year YEAR --write` and run `--year YEAR --check`. Update the default year and tests. Recheck coverage, ties, estimates and selected campuses such as Emory (139658). For Washington Monthly recheck the sheet headers, regional partition and ranks before any approved import.
3. Add the edition metadata and register approved snapshots in [the server loader](../web/src/lib/colleges/rankings/index.ts). Retain permitted earlier editions with their original denominators. Update tests, labels and release monitoring together. If a result is withdrawn, remove its public mapping and review history rather than forwarding the old position to the new edition.
4. Run lint, type checks, unit tests, importer checks and the signed-in Explore flow on the pull request. Verify release dates, links and mobile disclosure controls. Publish only through the reviewed deploy. For rollback revert the affected edition and snapshot together.
