"""Local 2027 Best Colleges evidence audit. No network or production writes."""
import base64
import csv
import hashlib
import json
import re
import unicodedata
import zlib
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit

import pymupdf
from usnews_national import national_tables
from usnews_programs import program_tables, social_tables

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT / "data/rankings/usnews/2027"
PDF = PRIVATE / "bestcolleges27-1793365751000615ccd793a-pp.pdf"
SHA256 = "1b72cf3f75217f59fc571a8aad86f00d05925f64a664eecba189ec8897fd9b07"
SCORECARD = ROOT / "data/College_Scorecard_Raw_Data_11022026/Most-Recent-Cohorts-Institution.csv"
COLLEGES = ROOT / "web/src/lib/colleges"
NU = "National Universities"
LAC = "National Liberal Arts Colleges"
CATEGORIES = {"Nat. U.": NU, "Nat. Lib. Arts": LAC, "Arts": "Arts", "Unranked": "Unclassified"}
for group, kind in [("U.", "Universities"), ("Coll.", "Colleges")]:
    for short, region in [("N", "North"), ("S", "South"), ("Mid. W", "Midwest"), ("W", "West")]:
        CATEGORIES[f"Reg. {group} ({short})"] = f"Regional {kind} ({region})"


ABBREVIATIONS = {
    "inst": "institute", "coll": "college", "col": "college", "sci": "science",
    "tech": "technology", "poly": "polytechnic", "univ": "university", "u": "university",
    "ag": "agricultural", "mech": "mechanical", "calif": "california", "okla": "oklahoma",
    "metro": "metropolitan", "acad": "academy", "crim": "criminal", "aero": "aeronautical",
}


def normalize(name):
    name = name.replace("—", "-").replace("–", "-")
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    name = re.sub(r"\bst\b", "saint", name.replace("&", " and "))
    name = name.replace("u.s.", "united states")
    name = re.sub(r"\b([a-z]+)\.(?=\W|$)", lambda m: ABBREVIATIONS.get(m[1], m[1]), name)
    return re.sub("[^a-z0-9]", "", name.removeprefix("the "))


def domain(value):
    return urlsplit("//" + re.sub("^https?://", "", value.strip().lower())).hostname or ""


def read_directory(doc):
    """Read the entries in typesetting order. D-2 is an example, not an entry."""
    spans = [(n, s["font"], round(s["size"], 1), s["text"].strip())
             for n in range(131, 266) for b in doc[n-1].get_text("dict", flags=0)["blocks"]
             for line in b.get("lines", []) for s in line["spans"] if s["text"].strip()]
    entries = []
    for i, (page, _, _, label) in enumerate(spans):
        if label != "U.S. News ranking:":
            continue
        # A phone or location can be absent. Preserve the printed campus suffix.
        j = i - 1
        if re.fullmatch(r"[\d() .-]+", spans[j][3]) and spans[j][2] == 7:
            j -= 1
        city, state = "", ""
        if spans[j][2] == 7:
            city, state = spans[j][3].rsplit(" ", 1)
            if not re.fullmatch("[A-Z]{2}", state):
                raise ValueError(f"Unrecognized location on PDF page {page}")
            j -= 1
        lines = []
        while j >= 0 and spans[j][0] == page and spans[j][1] == "AlternateGothicATF-Demi":
            _, _, size, part = spans[j]
            if size == 11 and part.isupper():
                break  # state header
            if size >= 10:
                lines.append(part)
            j -= 1
        name = re.sub(r"([–—-]) ", r"\1", " ".join(reversed(lines)))
        category, _, value = spans[i+1][3].partition(", ")
        if not name or category not in CATEGORIES or spans[i+1][0] != page:
            raise ValueError(f"Incomplete entry on PDF page {page}")
        if not re.fullmatch(r"No\. [1-9]\d*|second tier|unranked", value or category.lower()):
            raise ValueError(f"Unrecognized placement on PDF page {page}")
        rank = int(value[4:]) if value.startswith("No. ") else None
        website = spans[i+3][3] if spans[i+2][3] == "Website:" else ""
        entries.append(dict(name=name, state=state, city=city, domain=domain(website).removeprefix("www."),
                            page=page, category=CATEGORIES[category], rank=rank,
                            status="numbered" if rank else value or "unranked"))
    if len(entries) != 1551 or sum(bool(r["rank"]) for r in entries) != 1317:
        raise ValueError("Directory row counts changed")
    return entries


def school_index():
    """Test uniqueness against all Scorecard institutions before limiting to discovery."""
    schools = {}
    with SCORECARD.open(encoding="utf-8-sig") as stream:
        for r in csv.DictReader(stream):
            if not r["UNITID"].isdecimal():
                continue
            schools[int(r["UNITID"])] = dict(name=r["INSTNM"], city=r["CITY"], state=r["STABBR"],
                domain=domain(r["INSTURL"]).removeprefix("www."), aliases=r["ALIAS"].split("|"))
    return schools


# Manually checked against Scorecard and discovery/campuses.json. The
# Academy uses a separate admissions host and a spelled-out city. SUNY's
# Binghamton campus is listed in Vestal by Scorecard.
REVIEWED = {
    ("United States Air Force Academy", "CO", "academyadmissions.com"): 128328,
    ("Binghamton University—SUNY", "NY", "binghamton.edu"): 196079,
}


def link_directory(entries, schools):
    names, hosts = defaultdict(set), defaultdict(set)
    for uid, s in schools.items():
        for name in [s["name"], *s["aliases"]]:
            if len(normalize(name)) >= 4:
                names[s["state"], normalize(name)].add(uid)
        if "." in s["domain"]:
            hosts[s["state"], s["domain"]].add(uid)
    for row in entries:
        by_name = names[row["state"], normalize(row["name"])]
        by_host = hosts[row["state"], row["domain"]]
        by_city = {uid for uid in by_name | by_host if normalize(schools[uid]["city"]) == normalize(row["city"])}
        candidates = by_name & by_host if by_name and by_host else (by_name | by_host) & by_city
        uid = next(iter(candidates)) if len(candidates) == 1 else None
        row["unitid"] = uid
        row["basis"] = ("name+domain" if by_host and by_name else "name+city" if by_name else "domain+city") if uid else "review"
        checked = REVIEWED.get((row["name"], row["state"], row["domain"]))
        if checked:
            if checked not in by_name | by_host or uid not in (None, checked):
                raise ValueError("Reviewed campus identity changed")
            row.update(unitid=checked, basis="reviewed")
    counts = Counter(r["unitid"] for r in entries)
    for row in entries:
        if row["unitid"] and counts[row["unitid"]] > 1:
            row.update(unitid=None, basis="duplicate")


# Reviewed label expansions for this edition only. Preserve all campus
# qualifiers. The Michigan main list separately names Dearborn and Flint.
TABLE_LABELS = {
    "University of Michigan": "University of Michigan—Ann Arbor",
    "Stony Brook–SUNY": "Stony Brook University—SUNY",
    "U. of North Carolina–Charlotte": "University of North Carolina at Charlotte",
    "U. of N. Carolina–Chapel Hill": "University of North Carolina—Chapel Hill",
    "Bryn Athyn Col. of New Church": "Bryn Athyn College of the New Church",
    "Penn State–University Park": "Pennsylvania State University—University Park",
    "The Citadel, Military College of SC": "The Citadel, The Military College of South Carolina",
    "Cooper Union for Adv. of Sci. and Art": "Cooper Union for the Advancement of Science and Art",
}


def link_tables(rows, schools, entries):
    # No rank or list membership is used to decide which campus a label means.
    names = defaultdict(set)
    for uid, s in schools.items():
        for name in [s["name"], *s["aliases"]]:
            if len(normalize(name)) >= 4:
                names[normalize(name)].add(uid)
    for r in entries:
        if r["unitid"]:
            names[normalize(r["name"])].add(r["unitid"])
    for r in rows:
        ids = names[normalize(TABLE_LABELS.get(r["name"], r["name"]))]
        if r["state"]:
            ids = {uid for uid in ids if schools[uid]["state"] == r["state"]}
        r["unitid"] = next(iter(ids)) if len(ids) == 1 else None
        label_basis = "reviewed expansion" if r["name"] in TABLE_LABELS else "unique label"
        r["basis"] = label_basis if r["unitid"] else "review"
    counts = Counter((r["unitid"], r["category"]) for r in rows)
    for r in rows:
        if r["unitid"] and counts[r["unitid"], r["category"]] > 1:
            r.update(unitid=None, basis="duplicate")


def reconcile(roster, entries, national, supplements):
    """Only exact agreement on ID, category and number establishes the baseline."""
    directory = {r["unitid"]: r for r in entries if r["unitid"]}
    tables = {r["unitid"]: r for r in national if r["unitid"]}
    if len(tables) != sum(bool(row["unitid"]) for row in national):
        raise ValueError("Campus appeared in more than one national comparison group")
    held = []
    baseline = {}
    for uid in sorted(set(tables) | set(directory) | set(roster)):
        entry, table = directory.get(uid), tables.get(uid)
        if not table and uid not in roster and (entry["category"] not in (NU, LAC) or entry["status"] == "unranked"):
            continue
        if not entry or not table:
            reason = "Missing or unresolved directory or national table entry"
        elif table["category"] != entry["category"]:
            reason = "Different comparison groups"
        elif entry["status"] == "second tier" and table["band"] and uid not in roster:
            continue
        elif table["band"] or not table["rank"] or entry["rank"] != table["rank"]:
            reason = "No matching exact placement"
        else:
            if uid in roster:
                baseline[uid] = table
            continue
        held.append(dict(unitid=uid, reason=reason, directory_page=(entry or {}).get("page"),
                         table_page=(table or {}).get("page"), name=(entry or table or roster[uid])["name"]))
    for row in entries + national + supplements:
        if not row["unitid"]:
            held.append(dict(unitid=None, reason="Check campus identity", name=row["name"],
                             category=row["category"], page=row["page"]))
    pilot = []
    for r in [*baseline.values(), *supplements]:
        uid = r["unitid"]
        if uid not in baseline:
            continue
        entry = directory[uid]
        primary = r["category"] in (NU, LAC)
        pilot.append(dict(unitid=uid, campus=roster[uid]["name"], state=entry["state"], edition=2027,
                          category=r["category"], rank=r["rank"], tied=r["tied"],
                          support="table + directory" if primary else "table only",
                          table_label=r["name"], pdf_page=r["page"], printed_page=r["page"] - 2,
                          directory_label=entry["name"] if primary else "",
                          directory_pdf_page=entry["page"] if primary else "",
                          directory_identity=entry["basis"], table_identity=r["basis"], source_sha256=SHA256))
    return pilot, held


def roster_files():
    # An older checkout may use private copies of the two public ID lists.
    roster = COLLEGES / "discovery/campuses.json"
    data = json.loads((roster if roster.exists() else PRIVATE / "discovery.json").read_text())
    ipeds = COLLEGES / "ipeds-offerings.json"
    ids = (json.loads(ipeds.read_text())["locales"] if ipeds.exists()
           else json.loads((PRIVATE / "catalog.json").read_text()))
    return {r["unitId"]: r for r in data}, set(map(int, ids))


def audit():
    if hashlib.sha256(PDF.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Source changed. Review the edition, page map and permissions first.")
    roster, catalog = roster_files()
    schools = school_index()
    if not roster or not set(roster) <= catalog <= set(schools):
        raise ValueError("Check discovery, catalog and Scorecard IDs")
    with pymupdf.open(PDF) as doc:
        if len(doc) != 276 or "2027" not in doc[0].get_text():
            raise ValueError("Unexpected edition or layout")
        entries = read_directory(doc)
        national = national_tables(doc)
        supplements = program_tables(doc) + social_tables(doc)
    link_directory(entries, schools)
    link_tables(national + supplements, schools, entries)
    pilot, held = reconcile(roster, entries, national, supplements)
    baseline = [r for r in pilot if r["directory_pdf_page"]]
    secondary = [r for r in pilot if not r["directory_pdf_page"]]
    if len({(r["unitid"], r["category"]) for r in pilot}) != len(pilot):
        raise ValueError("Duplicate school and category")
    if len(baseline) != len(roster):
        raise ValueError(f"Unconfirmed discovery schools: {sorted(set(roster) - {r['unitid'] for r in baseline})}")
    summary = dict(edition=2027, source=PDF.name, sha256=SHA256, directory_entries=len(entries),
                   directory_statuses=Counter(r["status"] for r in entries),
                   catalog_size=len(catalog),
                   catalog_with_numbered_directory_entry=sum(r["unitid"] in catalog and bool(r["rank"]) for r in entries),
                   national_rows=len(national), national_bands=sum(bool(r["band"]) for r in national),
                   baseline=Counter(r["category"] for r in baseline), discovery_size=len(roster),
                   secondary_rows=len(secondary), secondary_campuses=len({r["unitid"] for r in secondary}),
                   secondary_categories=len({r["category"] for r in secondary}),
                   holds=held, print_notes=["National Universities has a gap in the printed sequence on PDF page 46.",
                       "The directory reports an exact placement at the start of an alphabetical band for a school missing from the table."])
    return pilot, summary


def package(pilot):
    """Serialize only approved campus facts, with deterministic group and campus order."""
    groups = defaultdict(list)
    for r in pilot:
        groups[r["category"]].append([r["unitid"], r["rank"], r["tied"], r["printed_page"]])
    if len(groups) != 48 or len(pilot) != 1008 or len(groups[NU]) + len(groups[LAC]) != 250:
        raise ValueError("Unexpected coverage. Review the edition before packaging.")
    order = [NU, LAC, "Public National Universities"]
    order.extend(sorted(set(groups) - set(order)))
    raw = json.dumps({label: sorted(groups[label]) for label in order}, separators=(",", ":")).encode()
    return base64.b64encode(zlib.compress(raw, 9)), hashlib.sha256(raw).hexdigest()


def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Write local review files under the private edition folder.")
    parser.add_argument("--package", action="store_true", help="Prepare a private server snapshot for this edition.")
    args = parser.parse_args()
    pilot, summary = audit()
    if args.package:
        payload, digest = package(pilot)
        path = PRIVATE / "server.b64"
        path.write_bytes(payload)
        path.chmod(0o600)
        summary["snapshot_sha256"] = digest
    if args.write:
        with (PRIVATE / "pilot.csv").open("w", newline="", encoding="utf-8-sig") as stream:
            writer = csv.DictWriter(stream, fieldnames=pilot[0].keys())
            writer.writeheader()
            writer.writerows(pilot)
        (PRIVATE / "audit.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        template = Path(__file__).with_name("review.template.html").read_text(encoding="utf-8")
        payload = json.dumps({"rows": pilot, "source": PDF.name}, ensure_ascii=False).replace("<", "\\u003c")
        (PRIVATE / "review.html").write_text(template.replace("/*PILOT*/", payload), encoding="utf-8")
    summary["holds"] = len(summary["holds"])
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
