# College rankings and annual review

Phase 8B introduced versioned public snapshots on the server, following the [IPEDS refresh](./IPEDS_REFRESH.md) model. Profiles, comparisons and authorized student, family and staff workspaces read the same campus evidence without live publisher requests.

## Reading the Phase 11 panel

**Rankings and methods** lists the current published results for the campus. **How to read this rank** explains the measure and links to the source table. **Earlier editions** preserves each year’s comparison group. **Look up rankings on publisher sites** surfaces direct links above **Compare ranking methods**, where each publisher’s guide expands separately. The compact workspace shows the same links inside **College rankings and methods**. Side-by-side comparisons show campus results and their methods.

The annual U.S. News edition supplies overall results first. Public National Universities is a separate comparison group. **More U.S. News rankings** opens program, specialty and social mobility results. **How to read this rank** shows the method, applicable weights and print citation. The NSF research-spending series retains its own dollar totals, denominators and history. Only the server reads the licensed edition after deployment. Only results for authorized campuses reach the viewer.

Rankings and reputation contribute no [personal fit points](./COLLEGE_DISCOVERY.md#how-personal-fit-works-in-phase-11), even when the student ranks reputation first. The separate legacy U.S. News fields lack a confirmed edition and tie information. They supply neither a result in this panel nor a score bonus in the earlier staff fallback.

## Using ranks in search and lists

Student and family lists, counselor planning, staff comparisons and both discovery pages read the current licensed edition used on the college profile. A school is matched by UNITID. Compact results carry the category, edition and any tie. Historical database columns stay in place for compatibility and supply no fallback. With no edition configured, the app omits ranking search controls and keeps the existing public series and methodology guides.

Search starts with all schools. Picking a list limits results to schools with a rank in that list. A maximum includes all ties at that position. A rank limit without a category applies independently to National Universities and National Liberal Arts Colleges. Rank sorting keeps those groups separate and places missing positions last. Missing coverage says nothing about a school's standing. University announcements remain separate from rank filters.

When refreshing an edition, run the ranking, discovery and college-list tests with the verified server package and again without it. Verify an overall rank, a program list, tied positions and a campus outside coverage. Keep the source files and packaged payload outside Git.

## Phase 12A and 12B · University announcements

Counselworks looks for U.S. News, Niche, Forbes, The Princeton Review, Money and TIME on university sites. These are selective announcements. A missing result says nothing about placement. Keep the existing public snapshots, external publisher guides and university announcements distinct. This process never downloads a commercial ranking list or gives a ranking fit points.

### Review and publication

In **College Planning → Sources**, select **All rankings** or a particular publisher. Check each candidate against its **Official source**, including the campus, publication, edition, category, comparison group, undergraduate program, result and any explicit tie. Review the edition excerpt separately from the result excerpt. A campus can report multiple categories in one article. An unnumbered mention is distinct from a rank. Money uses stars. An edition range such as 2026–27 is indexed by its end year. The release date alone cannot establish the edition.

**Approve link** shares the official university URL, publisher, edition, check date and an eligible topic label with the firm. The numeric value, unreviewed labels and excerpts stay in the staff review queue. A decision does not confer rights to display ranking numbers. See the reuse requirements below before changing the public projection. **Hide** removes that claim. If other approved claims use the same link, the link remains with their topics. A new revision requires fresh approval. A hold persists until explicitly reversed.

Students see **University announcements** on profiles and in comparisons. Shared college workspaces provide the same links to authorized staff, students and families. Expand the publisher guide by click, tap or keyboard for an explanation and methodology link. The newest approved edition appears first. Earlier approved announcements stay available while the university pages remain verifiable. The panel disappears when there are no eligible links. Searches, scoring and recommendation cards never request this feed.

The staff **Ranking conflicts** filter appears when a reviewable announcement disagrees with the annual guide on a comparable numeric rank or explicit tie. The comparison requires the same campus, provider, edition and an unambiguous category and program. An absent tie or missing claim is inconclusive. Check the official source before sharing its link. Approval and withdrawal of announcements never change the annual guide.

### How announcement evidence is checked

The parser keeps the publisher and edition together in one excerpt and each result in its own excerpt. It can separate a public placement from an overall placement, recognize a TIME edition spanning two years, and distinguish a Forbes New Ivies selection from the number of universities on the list. Related-story headlines cannot supply an edition for another article. When punctuation differs only in the style of quotation marks or dashes, the parser restores the original source text if there is a single match. It never joins noncontiguous excerpts.

When multiple pages in one search support the same provider, edition, category, comparison group and program, prefer the announcement that names the provider in its headline. Withhold conflicting results. Page diagnostics distinguish missing result language from missing publisher or edition language without storing rejected model output.

### Release checklist

1. Apply migrations 00084 through 00086 in order. Verify the ranking and discovery controls SQL suites on a disposable database. Follow the [shared discovery controls guide](./COLLEGE_SOURCES.md#release-and-monitor) for operator assignment and daily limits.
2. Confirm registration of **refresh-college-rankings** for daily citation checks and **dispatch-college-discovery** for new searches. The initial ranking schedule is 06:37 UTC. Owners and admins of the designated firm can adjust the daily start and limit in **Ranking discovery** or choose a campus and **Run now**. Empty and failed searches have two bounded retries within the scheduled budget. Direct matching of explicit U.S. News announcements and model results use the same evidence checks and approval queue.
3. Start with one campus per day to inspect the first Emory run. The [starting URLs](../web/src/lib/colleges/discovery/ranking-pages.ts) take priority on the first sweep, followed by student-list frequency and campus ID. The 250 campuses require at least 25 days at 10 per day. The two colleges sharing csbsju.edu require distinct campus names in each supporting quotation. The separate general discovery pilot continues to exclude these two.
4. Check **Ranking discovery** in Sources for new attempts, page and candidate counts, and recent failures. Each reserved campus consumes its slot even on empty results, timeout or retry. The crawler follows pinned campus hosts and respects robots policies. One search reads up to four pages and submits at most one structured extraction with up to 6,500 characters per page and 12 candidate claims. The model receives only campus name, page indices, titles and public text. No external fetch or model call occurs at page view time.
5. Each day, refresh healthy citations due after a week and retry changed or unavailable sources after a day. Claims on one page share a fetch. Checks older than 30 days stop publishing. A change to either supporting excerpt or its surrounding context withdraws the link pending verification and review. The next search can propose a replacement. An unchanged university URL may support an additional edition. The worker returns to least recently attempted campuses after at least 30 days, including during annual publication season.
6. Review the starting URLs, year ranges, publisher guides and newly announced editions each year. During rollback, pause searches, revert the application and leave migration 00084 in place so earlier publication functions continue to exclude the ranking records.

## What can be published

[Editions](../web/src/lib/colleges/rankings/editions.json) separates the provider, series, optional six-digit CIP, edition, dates, sources, factor weights and interpretation. Preserve all four identity fields when loading and comparing data.

- **Public** requires a reuse source, attribution, a verified field size and approved data. Include only exact IPEDS UNITIDs. Preserve the original ranks, ties, ranges, estimates and field sizes even when the campus roster is smaller. Results are shown only when a current entry exists. Individual earlier editions can be expanded with their own methods.
- **Licensed** results come from the private server snapshot described in [the guide import instructions](../tools/rankings/README.md). The 2027 edition displays verified ties and print page references. Only the two overall groups have a confirmed field size. An omitted campus or program conveys no ranking information.
- **Link only** supports an editorial explanation and links to a publisher's list and method. It cannot include rank rows. The Niche computer science guide appears only for schools reporting CIP 11.0701. Guide availability makes no claim that a publisher ranked the college.
- Never commit proprietary data files, credentials or contracts. Before adding licensed results, establish permitted audiences, storage, historical retention, display terms, corrections and deletion at expiry. A limited license needs separate restricted storage and access checks. The current public snapshot path only supports data approved for indefinite redistribution. No source contributes to an aggregate rank.

### U.S. News intake

The [third-party scraper](https://github.com/kaijchang/USNews-College-Scraper) illustrates search response fields, including a display rank and ties. The sample lacks a verified edition and exact campus IDs. Keep it out of the import path. A business reputation score cannot substitute for an undergraduate business rank.

The owner confirmed permission for the 2027 guide. Keep the book, review exports and deployment data out of Git. For future editions confirm the source, storage, display and retention terms for students, families and staff. Record the category, program when applicable, display rank or band, ties, cohort size, source and methodology. Resolve campuses to verified UNITIDs before publication. Quarantine ambiguous campuses and missing editions for review. Check corrections during the year and keep expired results out of the current view.

## Current coverage

| Source | Coverage and handling |
| --- | --- |
| [NSF NCSES FY 2025](https://ncses.nsf.gov/surveys/higher-education-research-development/2025) | NSF 27-308, Table 4. 777 of 1,400 catalog colleges, 934 ranked institutions, 33 imputed amounts, 62 ties in the catalog. Measures total research expenditures across disciplines. |
| [NSF NCSES FY 2024](https://ncses.nsf.gov/surveys/higher-education-research-development/2024) | NSF 26-304, Table 4 as originally published. 648 verified catalog colleges, 925 ranked institutions. Original figures only. See [NCSES reuse guidance](https://ncses.nsf.gov/about/contact). |
| [Washington Monthly 2026](https://washingtonmonthly.com/2026-college-guide/) | Dry run of the public workbook matched 1,309 catalog campuses among 1,504 nationally. Five measures across six sheets. Only the methodology guide and publisher links are displayed. |
| U.S. News 2027 | 250 discovery campuses with exact agreement between the main table and directory. An additional 758 results across 218 schools are drawn from individual tables. The 48 categories are separate series. The editorial guide remains available without a licensed result. |
| Niche 2027 and Money 2026 | Method guides and source links. Money uses stars. |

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
