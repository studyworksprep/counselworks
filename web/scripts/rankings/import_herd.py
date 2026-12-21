"""Build HERD ranking snapshots with Python 3.9+ (standard library).

From web/, run python3 scripts/rankings/import_herd.py to verify the sources.
Default FY 2025. Use --year 2024 for the verified portion of the prior edition.
Add --write to replace the snapshot only after all checks pass.

National Center for Science and Engineering Statistics (NCSES), 24 November 2026.
Higher Education Research and Development: Fiscal Year 2025. NSF 27-308, Table 4.
https://ncses.nsf.gov/surveys/higher-education-research-development/2025
FY 2024: NSF 26-304, Table 4, released 23 December 2025.
https://ncses.nsf.gov/surveys/higher-education-research-development/2024
Public use: https://ncses.nsf.gov/about/contact
"""

import argparse
import csv
import hashlib
import io
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
from decimal import Decimal
from pathlib import Path
from typing import NamedTuple
from zipfile import ZipFile

COLLEGES = Path(__file__).resolve().parents[2] / "src/lib/colleges"
BASE = "https://ncses.nsf.gov"


class Edition(NamedTuple):
    publication: str
    population: int
    table_sha256: str
    standard_sha256: str
    short_sha256: str


# Review NCSES corrections before accepting new source digests.
EDITIONS = {
    2025: Edition(
        "nsf27308", 934,
        "a2246a09ae386264bd88ac46e78771f6904e49e378a271ef09e8162b70cea63a",
        "af1a742aa14de2bfe26d7f788e901941f01c07afbd40ce25a124f04ffed44f90",
        "4f57d3cc87d49900d50a2857658c98b16059c78134803fd16b38e7fe2d4a8ac8",
    ),
    2024: Edition(
        "nsf26304", 925,
        "5a56e5c3fc00e02cf9fcaf2bc9616d1bdaa9800f7825cfad6b0b368a07198a95",
        "50b311eb598d2932319b3e76025dfdf059c5fe0aea98d65a2143f85e4ba664b3",
        "f3ac08aa7600fa00c25f738b8763364347ad29577f4a68714cfa4453a0932d30",
    ),
}


class Total(NamedTuple):
    institution: str
    unit_id: str
    thousands: int
    estimated: bool
    name: str = ""


class Published(NamedTuple):
    rank: int
    thousands: int
    estimated: bool
    name: str = ""


def download(url, digest):
    with urllib.request.urlopen(url, timeout=120) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Source changed, review before importing {url}")
    return ZipFile(io.BytesIO(data))


def imputed(status):
    if status not in ("", "i"):
        raise ValueError(f"Unexpected imputation flag {status!r}")
    return status == "i"


def read_totals(stream, year):
    for row in csv.DictReader(stream):
        if row["questionnaire_no"] != "01.g":
            continue
        if row["year"] != str(year) or row["row"] != "Total" or row["column"]:
            raise ValueError(f"Unexpected FY {year} total row")
        yield Total(row["inst_id"], row["ipeds_unitid"], int(row["data"]),
                    imputed(row["status"]), row["inst_name_long"])


def positive_integer(value):
    # Excel writes these as decimals, sometimes in scientific notation.
    number = Decimal(value)
    if number <= 0 or number != int(number):
        raise ValueError(f"Expected a positive whole number, got {value!r}")
    return int(number)


def read_table(workbook):
    # Sheet 1 has five heading rows and an all-institutions aggregate.
    strings = [
        "".join(node.itertext())
        for node in ET.fromstring(workbook.read("xl/sharedStrings.xml"))
    ]
    sheet = ET.fromstring(workbook.read("xl/worksheets/sheet1.xml"))
    for row in sheet.iterfind(".//{*}row"):
        if int(row.attrib["r"]) < 7:
            continue
        cells = {}
        for cell in row.iterfind("{*}c"):
            key = cell.attrib["r"][0]
            if key in ("A", "B", "C", "D"):
                value = cell.findtext("{*}v", "")
                cells[key] = strings[int(value)] if cell.get("t") == "s" else value
        yield Published(positive_integer(cells["B"]), positive_integer(cells["C"]),
                        imputed(cells.get("D", "")), cells["A"])


def load_edition(year):
    edition = EDITIONS[year]
    pub = edition.publication
    url = f"{BASE}/pubs/{pub}/assets/data-tables/tables/{pub}-tab004.xlsx"
    with download(url, edition.table_sha256) as workbook:
        table = list(read_table(workbook))
    if len(table) != edition.population:
        raise ValueError(f"Expected {edition.population} ranked institutions, found {len(table)}")

    totals = []
    source = f"{BASE}/821/assets/0/files/higher_education_r_and_d_{year}"
    forms = [("herd", "", edition.standard_sha256), ("short", "_short", edition.short_sha256)]
    for name, suffix, digest in forms:
        with download(source + suffix + ".zip", digest) as archive:
            with archive.open(f"{name}{year}.csv") as stream:
                totals.extend(read_totals(io.TextIOWrapper(stream, encoding="latin-1"), year))
    return table, totals


def amount(row):
    return (row.thousands, row.estimated)


def normalized_name(row):
    return " ".join(row.name.casefold().split())


def unique_index(rows, key):
    counts = Counter(map(key, rows))
    return {key(row): row for row in rows if counts[key(row)] == 1}


def historical_identities(table, totals):
    """Require a one-to-one link between full CSV names and abbreviated table names."""
    by_amount = unique_index(table, amount)
    by_name = unique_index(table, normalized_name)
    by_id = unique_index(totals, lambda row: row.unit_id)
    identities = {}
    for key, row in unique_index(totals, amount).items():
        published = by_amount.get(key)
        if not published or row.unit_id not in by_id:
            continue
        short, full = normalized_name(published), normalized_name(row)
        if short and short in by_name and full:
            identities[row.unit_id] = (row.institution, full, short)
    return identities


def validate(table, totals, require_complete):
    institutions = {r.institution for r in totals}
    if "" in institutions or len(institutions) != len(totals):
        raise ValueError("Missing or duplicate NCSES institution")
    if require_complete and Counter(map(amount, totals)) != Counter(map(amount, table)):
        raise ValueError("Expenditures or imputation flags disagree with Table 4")

    # Equal totals must have identical published ranks, even if some campuses
    # cannot be linked to a single UNITID or are outside the catalog.
    ranks = {}
    for position, row in enumerate(sorted(table, key=lambda r: -r.thousands), 1):
        if row.rank != ranks.setdefault(row.thousands, position):
            raise ValueError("Inconsistent published ranks or ties in Table 4")
    return ranks


def reconcile(table, totals, catalog, reference=None):
    """Validate the whole survey before limiting results to known single campuses."""
    ranks = validate(table, totals, require_complete=reference is None)
    if reference is not None:
        # FY 2024 public-use files were revised. Only keep original, unchanged
        # totals and flags with exact matching respondent IDs, UNITIDs, and both
        # forms of the name across releases. Never import newer values or ranks.
        validate(*reference, require_complete=True)
        current = historical_identities(*reference)
        original = historical_identities(table, totals)
        catalog = {key for key, identity in original.items()
                   if key in catalog and current.get(key) == identity}
    counts = Counter(r.thousands for r in table)
    ids = Counter(r.unit_id for r in totals)
    result = []
    for row in totals:
        key = row.unit_id
        if not re.fullmatch(r"[1-9][0-9]{5}", key) or ids[key] != 1 or key not in catalog:
            continue
        result.append({
            "unitId": int(key),
            "rank": ranks[row.thousands],
            "tied": counts[row.thousands] > 1,
            "value": row.thousands * 1000,
            "estimated": row.estimated,
        })
    return sorted(result, key=lambda r: r["unitId"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--year", type=int, choices=EDITIONS, default=2025)
    output_mode = parser.add_mutually_exclusive_group()
    output_mode.add_argument("--check", action="store_true", help="fail if the snapshot is missing or different")
    output_mode.add_argument("--write", action="store_true", help="replace the checked-in snapshot")
    args = parser.parse_args()
    catalog = json.loads((COLLEGES / "ipeds-offerings.json").read_text(encoding="utf-8"))["locales"]
    output = COLLEGES / f"rankings/herd-{args.year}.json"
    table, totals = load_edition(args.year)
    reference = load_edition(2025) if args.year == 2024 else None
    rows = reconcile(table, totals, catalog, reference)
    if not rows:
        raise ValueError("No matching UNITIDs in the catalog")
    print(f"FY {args.year} has {len(table)} ranked institutions. Matched {len(rows)} of {len(catalog)} "
          f"catalog colleges, {sum(r['estimated'] for r in rows)} estimated, "
          f"{sum(r['tied'] for r in rows)} tied.")
    snapshot = json.dumps(rows, separators=(",", ":")) + "\n"
    if args.write:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(snapshot, encoding="utf-8")
        print(f"Wrote {output}")
    elif output.exists() and output.read_text(encoding="utf-8") == snapshot:
        print("Dry run. Snapshot is current.")
    elif args.check:
        parser.error("Snapshot is missing or would change. Review the source and catalog.")
    else:
        print("Dry run. Snapshot would change. Pass --write to update.")


if __name__ == "__main__":
    main()
