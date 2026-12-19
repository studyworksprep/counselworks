#!/usr/bin/env python3
"""Rebuild the server-side IPEDS snapshot. See docs/IPEDS_REFRESH.md."""

import argparse
import csv
import hashlib
import io
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

DATA = Path(__file__).resolve().parents[1] / "web/src/lib/colleges"
OUTPUT = DATA / "ipeds-offerings.json"
YEAR = 2025
BASE = "https://nces.ed.gov/ipeds/complete-data-files/"
SHA256 = {
    f"C{YEAR}DEP": "c4e3813c7ed65c0e94d1ac458089969d072293044845f680b12588f678623112",
    f"C{YEAR}DEP_Dict": "b740e7b7da96d859fea2f0b3896537f087101e9172b655166d2c7b9e29dab5cb",
    f"HD{YEAR}": "aadad9277a2255c85813b6d206475ddbf8a7330d79cc0236c2ecae685b00f1bf",
}
CIP = re.compile(r"[0-9]{2}\.[0-9]{4}")
LOCALES = {11, 12, 13, 21, 22, 23, 31, 32, 33, 41, 42, 43}


def source(directory, name, member):
    filename = name + ".zip"
    if directory:
        data = (directory / filename).read_bytes()
    else:
        with urlopen(BASE + filename, timeout=60) as response:
            data = response.read()
    digest = hashlib.sha256(data).hexdigest()
    if digest != SHA256[name]:
        raise ValueError(f"Unexpected SHA-256 for {filename} ({digest}). Review the NCES release first.")
    with ZipFile(io.BytesIO(data)) as archive:
        return io.BytesIO(archive.read(member))


def rows(directory, name):
    data = source(directory, name, name.lower() + ".csv")
    with io.TextIOWrapper(data, encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def cip_titles(directory):
    # NCES lists its six-digit CIP titles on the Frequencies sheet of
    # the release's data dictionary. The pinned XLSX uses shared strings.
    data = source(directory, f"C{YEAR}DEP_Dict", f"c{YEAR}dep.xlsx")
    with ZipFile(data) as workbook:
        strings = ["".join(s.itertext()) for s in ET.fromstring(workbook.read("xl/sharedStrings.xml"))]
        sheet = ET.fromstring(workbook.read("xl/worksheets/sheet4.xml"))
    titles = {}
    for row in sheet.findall(".//{*}row"):
        values = {}
        for cell in row.findall("{*}c"):
            value = cell.findtext("{*}v")
            if value:
                values[cell.attrib["r"][0]] = strings[int(value)] if cell.get("t") == "s" else value
        code = values.get("D", "")
        if values.get("A") == "CIPCODE" and CIP.fullmatch(code):
            title = " ".join(values["E"].split())
            if not title or code.replace(".", "") in titles:
                raise ValueError(f"Missing or duplicate CIP title for {code}")
            titles[code.replace(".", "")] = title
    return titles


def build(directory):
    schools = json.loads((DATA / "college-research-data.json").read_text(encoding="utf-8"))["bySchool"]
    if not schools:
        raise ValueError("Empty campus roster")
    programs = {unit: [] for unit in schools}
    totals = {}
    for row in rows(directory, f"C{YEAR}DEP"):
        unit, code = row["UNITID"], row["CIPCODE"]
        if unit not in programs:
            continue
        flag = int(row["PBACHL"])
        if code == "99":
            totals[unit] = flag
        elif CIP.fullmatch(code):
            if flag not in (0, 1):
                raise ValueError(f"Unexpected PBACHL for {unit}, {code}")
            if flag:
                programs[unit].append(code.replace(".", ""))

    # Reconcile each school against NCES's control total. Two-digit
    # summaries must never appear as additional programs.
    for unit, codes in programs.items():
        if not codes or len(codes) != len(set(codes)) or len(codes) != totals.get(unit):
            raise ValueError(f"Check bachelor's coverage and CIP grand total for UNITID {unit}")
        codes.sort()
    titles = cip_titles(directory)
    used = {code for codes in programs.values() for code in codes}
    if used - titles.keys():
        raise ValueError(f"Missing CIP titles: {sorted(used - titles.keys())}")

    locales = {}
    for row in rows(directory, f"HD{YEAR}"):
        unit = row["UNITID"]
        if unit in schools:
            locale = int(row["LOCALE"])
            if locale not in LOCALES or unit in locales:
                raise ValueError(f"Invalid or duplicate LOCALE for UNITID {unit}")
            locales[unit] = locale
    if schools.keys() != locales.keys():
        raise ValueError(f"Missing locales: {sorted(schools.keys() - locales.keys())}")
    print(f"{len(locales):,} campuses, {sum(map(len, programs.values())):,} offerings, {len(used):,} titles")
    return {"titles": {code: titles[code] for code in used}, "programs": programs, "locales": locales}


def render(sections):
    # Keep each school on one line so annual changes can be reviewed by UNITID.
    blocks = [f'  "year": {YEAR}']
    for name, records in sections.items():
        lines = []
        for key, value in sorted(records.items()):
            encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
            lines.append(f'    "{key}": {encoded}')
        blocks.append(f'  "{name}": {{\n' + ",\n".join(lines) + "\n  }")
    return "{\n" + ",\n".join(blocks) + "\n}\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Read the pinned ZIP files locally instead of downloading.")
    parser.add_argument("--check", action="store_true", help="Compare the checked-in snapshot without writing.")
    args = parser.parse_args()
    content = render(build(args.source_dir)).encode("utf-8")
    if args.check:
        if not OUTPUT.exists() or content != OUTPUT.read_bytes():
            sys.exit("Checked-in IPEDS snapshot differs from the pinned release")
    else:
        OUTPUT.write_bytes(content)


if __name__ == "__main__":
    main()
