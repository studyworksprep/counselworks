"""Check the Washington Monthly 2026 workbook locally. No data is published.

From web/, run python3 scripts/rankings/import_monthly.py /path/to/workbook.xlsx
Review a new edition's methodology and permissions before changing the pin.
"""

import argparse
import hashlib
import io
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

SOURCE = "https://washingtonmonthly.com/wp-content/uploads/2026/10/FULL-Main-Rankings-7.2.26-Copy.xlsx"
SHA256 = "7d88f9fdb95178cb58bff2e45cc62993b9efaa2ddd4ec4909439534fbf871458"
CATALOG = Path(__file__).resolve().parents[2] / "src/lib/colleges/ipeds-offerings.json"
SHEETS = ("All", "Northeast", "Southeast", "Midwest", "South", "West")
RANKS = {"B": "Rank", "AA": "Access rank", "AB": "Affordability rank",
         "AC": "Outcomes rank", "AD": "Service rank"}
HEADERS = {"A": "UnitID", "C": "Name", **RANKS}


def sheet_rows(sheet, strings):
    # Row 1 groups the columns. Row 2 contains the actual column labels.
    for index, row in enumerate(sheet.findall(".//{*}row")[1:], start=2):
        values = {}
        for cell in row.findall("{*}c"):
            column = cell.attrib["r"].rstrip("0123456789")
            if column not in HEADERS:
                continue
            value = cell.findtext("{*}v", "")
            if column in values or cell.find("{*}f") is not None:
                raise ValueError(f"Duplicate or calculated cell in row {index}")
            values[column] = strings[int(value)] if cell.get("t") == "s" else value
        if index == 2:
            if values != HEADERS:
                raise ValueError("Unexpected workbook columns")
        else:
            yield values


def normalize_sheet(rows, catalog):
    """Validate the complete field before filtering by exact IPEDS UNITID."""
    campuses = {}
    for index, row in enumerate(rows, start=3):
        unit = row.get("A", "")
        if not re.fullmatch(r"[1-9][0-9]{5}", unit) or not row.get("C", "").strip():
            raise ValueError(f"Invalid campus in row {index}")
        if int(unit) in campuses:
            raise ValueError(f"Duplicate UNITID in row {index}")
        if any(not re.fullmatch(r"[1-9][0-9]*", row.get(col, "")) for col in RANKS):
            raise ValueError(f"Invalid rank in row {index}")
        campuses[int(unit)] = row
    if not campuses:
        raise ValueError("Empty ranking field")

    categories = {}
    for col, label in RANKS.items():
        ranks = {unit: int(row[col]) for unit, row in campuses.items()}
        counts = Counter(ranks.values())
        # Competition ties consume positions, e.g. 1, 2, 2, 4.
        expected = 1
        for rank in sorted(counts):
            if rank != expected:
                raise ValueError(f"Invalid positions in {label}")
            expected += counts[rank]
        categories[label] = {
            "fieldSize": len(campuses),
            "entries": [
                {"unitId": unit, "rank": rank, "tied": counts[rank] > 1}
                for unit, rank in ranks.items() if unit in catalog
            ],
        }
    return set(campuses), categories


def read_workbook(data, catalog):
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError("Unrecognized Washington Monthly workbook. Review the source before use.")
    result = {}
    regional = set()
    with ZipFile(io.BytesIO(data)) as book:
        sheets = ET.fromstring(book.read("xl/workbook.xml")).findall(".//{*}sheet")
        if tuple(s.get("name") for s in sheets) != SHEETS:
            raise ValueError("Unexpected regional sheets")
        strings = ["".join(s.itertext()) for s in ET.fromstring(book.read("xl/sharedStrings.xml"))]
        for number, name in enumerate(SHEETS, start=1):
            sheet = ET.fromstring(book.read(f"xl/worksheets/sheet{number}.xml"))
            units, result[name] = normalize_sheet(sheet_rows(sheet, strings), catalog)
            if name == "All":
                national = units
            elif units & regional:
                raise ValueError("Duplicate campus across regions")
            else:
                regional.update(units)
        if regional != national:
            raise ValueError("Regional and national campus sets differ")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    args = parser.parse_args()
    catalog = {int(unit) for unit in json.loads(CATALOG.read_text())["locales"]}
    try:
        regions = read_workbook(args.workbook.read_bytes(), catalog)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(f"Washington Monthly 2026 dry run, {len(catalog)} catalog campuses")
    for name, categories in regions.items():
        overall = categories["Rank"]
        print(f"{name}: {len(overall['entries'])} matches, {overall['fieldSize']} institutions, "
              f"{len(categories)} lists validated")


if __name__ == "__main__":
    main()
