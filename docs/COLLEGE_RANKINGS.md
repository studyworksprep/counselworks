# College rankings and annual review

Phase 8B starts with versioned, public snapshots on the server, following the [IPEDS refresh](./IPEDS_REFRESH.md) model. It requires no migration, live publisher requests on page views or new privileges. The student profile and comparison and the existing authorized student, family and staff workspaces use the same campus evidence. Search cards, recommendations, fit weights and the older U.S. News columns are unchanged. The old seed lacks a confirmed edition and tie flags, so it cannot supply this feature.

## What can be published

[Editions](../web/src/lib/colleges/rankings/editions.json) separates the provider, series, optional six-digit CIP, edition, dates, sources, factor weights and interpretation. Preserve all four identity fields when loading and comparing data.

- **Public** requires a reuse source, attribution, a verified field size and approved data. Include only exact IPEDS UNITIDs. Preserve the original ranks, ties, ranges, estimates and field sizes even when the campus roster is smaller. Results are shown only when a current entry exists. Individual earlier editions can be expanded with their own methods.
- **Link only** supports an editorial explanation and links to a publisher's list and method. It cannot include rank rows. The Niche computer science guide appears only for schools reporting CIP 11.0701. Guide availability makes no claim that a publisher ranked the college.
- Never commit proprietary data files, credentials or contracts. Before adding licensed results, establish permitted audiences, storage, historical retention, display terms, corrections and deletion at expiry. A limited license needs separate restricted storage and access checks. The current public snapshot path only supports data approved for indefinite redistribution. No source contributes to an aggregate rank.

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
