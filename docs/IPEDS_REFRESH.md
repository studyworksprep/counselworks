# Updating bachelor’s programs and campus settings

Counselworks matches the existing catalog to NCES records by the campus’s IPEDS UNITID, stored as `scorecard_id`. The roster is the set of keys in `bySchool` in [college-research-data.json](../web/src/lib/colleges/college-research-data.json). The [generated snapshot](../web/src/lib/colleges/ipeds-offerings.json) contains only public campus IDs, program codes and titles, locale codes and the release year. The application reads it on the server. A release requires a code deployment and no database migration.

## Sources and scope

| NCES source | Evidence | Interpretation |
| --- | --- | --- |
| [C2025DEP](https://nces.ed.gov/ipeds/complete-data-files/C2025DEP.zip) and [dictionary](https://nces.ed.gov/ipeds/complete-data-files/C2025DEP_Dict.zip) | IPEDS Completions, July 1, 2024 through June 30, 2025, provisional release | A six-digit CIP row with `PBACHL = 1` identifies a reported bachelor’s program, even if it had zero graduates. Two-digit rows are summaries. Code 99 gives the campus total. |
| [CIP 2020](https://nces.ed.gov/ipeds/cipcode/resources.aspx?y=56) | Six-digit program titles in the C2025DEP dictionary’s Frequencies sheet | The generator strips the decimal point, keeps leading and trailing zeros, and normalizes whitespace in titles. Two different codes can share a title. |
| [HD2025](https://nces.ed.gov/ipeds/complete-data-files/HD2025.zip) and [dictionary](https://nces.ed.gov/ipeds/complete-data-files/HD2025_Dict.zip) | IPEDS Directory, 2025–26, release 1 | `LOCALE` describes the campus address. City codes 11, 12 and 13 indicate a principal city with at least 250,000 residents, 100,000–249,999 residents or fewer than 100,000 residents, respectively. |

A reported offering is evidence for the stated academic year. It cannot establish current enrollment availability, direct admission, program restrictions or class size. A missing record calls for further research. A federal town code cannot establish whether a college dominates local life.

The 2025 snapshot covers 1,400 campuses, 73,820 campus–program pairs and 1,224 distinct program codes. Grouping those codes by the first four digits gives 58,055 campus–field pairs, including all 49,785 in the historical completions snapshot. The two snapshots serve different purposes and should be maintained separately.

## Rebuild and verify

Run from the repository root with Python 3.9 or newer. The [generator](../tools/build-ipeds-offerings.py) uses the standard library and pins each input archive by SHA-256.

```sh
python3 tools/build-ipeds-offerings.py --check
```

For an offline check, place the original C2025DEP.zip, C2025DEP_Dict.zip and HD2025.zip outside the checkout and pass `--source-dir /path/to/archives`. The same digest checks apply. Keep approved archives for reproducibility in case NCES revises a file in place.

## Annual review

1. Check **Complete Data Files** under [Use the Data](https://nces.ed.gov/ipeds/use-the-data) for a new release or revision. Review both data dictionaries for changes to reporting periods, CIP taxonomy, variable definitions and locale codes. Check the current catalog roster against the intended UNITIDs.
2. Download the corresponding archives from NCES and verify their contents before updating `YEAR` and `SHA256` in the generator. Investigate a changed digest even when the filename is unchanged. Check the CIP dictionary sheet and columns if its format has changed.
3. Run `python3 tools/build-ipeds-offerings.py` and then rerun with `--check`. The generator rejects unexpected flags, missing titles, duplicate programs, missing campus coverage, unknown locales and disagreements with each campus’s published grand total. Resolve gaps against the source files before publishing.
4. Review the diff by campus, changes in coverage, and additions or closures. Spot-check Emory University (139658), including Computer Science (11.0701) and large city (11). Check a program with zero graduates and a campus in each city size. Review field mappings, release labels, counts, documentation and tests.
5. In `web`, run `npm run type-check`, `npm run lint` and `npm test`. Submit the snapshot and accompanying changes together and verify the student and counselor flows in the preview.
