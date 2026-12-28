# U.S. News Best Colleges 2027 · annual guide import

**Use the annual guide to establish each campus's overall category and rank.**
Schools select which results to mention in announcements. A public-university
placement cannot fill a missing National Universities result. Continue searching
for other publishers, new editions, corrections and categories outside the book.

## What the December 28, 2026 pilot found

The discovery roster and catalog came from Counselworks main at `dc07eb1`.
The local audit is read-only. Production uses a separately configured server snapshot.

| Evidence | Coverage | Interpretation |
| --- | ---: | --- |
| Overall, National Universities | 151 campuses | Exact agreement between the list and directory in the same edition |
| Overall, National Liberal Arts Colleges | 99 campuses | Same two checks in a separate comparison group |
| Additional results | 758 rows across 218 campuses | 46 categories, each supported by one table |
| Wider IPEDS catalog | 1,214 of 1,400 campuses | Numbered directory matches only, pending broader table checks |

The 2027 U.S. News announcement queue contained two overall observations for the
roster, both awaiting review. The pilot matched all five comparable observations,
including those two. Two additional announcement topics fell outside the pilot.
These counts describe available evidence on the review date. They do not measure
search success per run or the number of published rankings.

## Reproduce locally

Keep the book and generated files together under the Git-ignored
`data/rankings/usnews/2027/` directory, outside the web application. Use the
original PDF filename defined in `usnews_2027.py` and the November 2026 College
Scorecard institution file in `data/`. The script reads the app's
`discovery/campuses.json` and the keys of `ipeds-offerings.json`'s `locales`.
On older checkouts it can read local copies of the roster and ID list named
`discovery.json` and `catalog.json` in the private edition directory.

Run from the repository root with Python 3.9 or newer. No API keys, database
access, AI calls or network requests are used by the audit.

```sh
umask 077
python3 -m venv /tmp/counselworks-rankings
/tmp/counselworks-rankings/bin/python -m pip install -r tools/rankings/requirements.txt
/tmp/counselworks-rankings/bin/python -B -m unittest discover -s tools/rankings
/tmp/counselworks-rankings/bin/python -B tools/rankings/usnews_2027.py
/tmp/counselworks-rankings/bin/python -B tools/rankings/usnews_2027.py --write
```

Without `--write` the audit only prints summary counts. With it, the script
replaces three local review files. Open `review.html` next to the PDF for
campus search and page links. `pilot.csv` records identifiers, category,
placement, ties, matching evidence, page locators and source digest.
`audit.json` includes counts and unresolved evidence, which can include more
than one entry for the same campus. Keep all three files private.

## Validation and limits

- The source digest, page count, layout checks and row counts are specific to
  this edition. Pages below refer to the PDF viewer's one-based numbering.
- Match directory entries (131–265) to Scorecard UNITIDs by state plus name,
  city and domain evidence. Check uniqueness across the full federal dataset.
  Two reviewed exceptions address the Air Force Academy and Binghamton.
  Resolve printed table labels separately using aliases and campus qualifiers.
  Never choose a campus by its rank.
- Require the same campus, comparison group and exact rank in the main list
  (40–54) and directory. A mismatch stops the roster export. The two entries
  provide a transcription check within one publication. Count ties across
  pages before filtering to the roster. Never assign a number from an
  alphabetized range. Outside the pilot, page 46 skips a position, and one
  directory placement at a band boundary lacks a matching table row.
- Additional lists cover public National Universities (49), undergraduate
  business, engineering, computer science, nursing and selected specialties
  (76–83), and social mobility (84–87). Keep the engineering degree groups
  separate. Some lists show only top schools. An omission indicates unknown
  coverage. Do not infer a denominator from the printed row count.
- Regional overall lists and other unparsed tables need their own validation
  before expanding to the full catalog.

## Annual release and rollback

The owner confirmed permitted use for the 2027 deployment on December 28, 2026.
The approved display is in signed-in college profiles, comparisons, shared
workspaces and staff review. Keep the original files off the server. Check
the publisher's permitted uses, methods, categories, page map and campus
identities again for each new edition.

1. Run the audit above and review all changes, holds and ties. Run
   `python -B tools/rankings/usnews_2027.py --package` with the same virtualenv.
   The command writes `server.b64` beside the book. It contains only comparison
   group labels and tuples of UNITID, rank, tie status and printed page.
   Compression and Base64 are transport encodings. Treat this file as private.
2. Compare the reported snapshot SHA-256 with the pinned value in
   `web/src/lib/colleges/rankings/usnews.ts`. The digest covers the original
   JSON before compression. Update the reader and tests together for a reviewed
   correction. Keep a new edition separate and never copy a prior year's weights.
3. In a trusted shell, run the licensed tests from the repository root. Use a
   disposable test backend for signed-in browser tests. Never run fixture writes
   against the production database.

   ```sh
   export USNEWS_BEST_COLLEGES_2027="$(cat data/rankings/usnews/2027/server.b64)"
   (cd web && npm test && npm run type-check && npm run lint)
   unset USNEWS_BEST_COLLEGES_2027
   ```

4. Set the same snapshot as a sensitive, production-only server variable
   `USNEWS_BEST_COLLEGES_2027` on the Counselworks Vercel project before deploying
   the reviewed code. Never use a public prefix, log the payload or paste it in a PR.
   Check the build and confirm that profiles show the correct edition and peer group.
   A missing variable leaves public results, guides and announcements available.
   A mismatched digest rejects the whole licensed snapshot.
5. To withdraw the edition, remove the variable and redeploy. To restore a prior
   revision, restore the reviewed variable and matching application release together.
   Handle prior deployments and private copies according to the applicable terms.
