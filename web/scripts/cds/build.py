"""Join public Common Data Set evidence to exact campus IDs. See docs/CDS_REFRESH.md."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import re
from urllib.parse import urlsplit

from aid import parse_aid
from fetch import DIGEST

HERE = Path(__file__).resolve().parent
COLLEGES = HERE.parents[1] / "src/lib/colleges"
OUT = COLLEGES / "cds-data.json"
BANDS = ("2-9", "10-19", "20-29", "30-39", "40-49", "50-99", "100+", "total")
AID_KEYS = ("H.201", "H.203", "H.204", "H.205", "H.208", "H.209", "H.211", "H.2A01", "H.2A02")
EDITIONS = {f"{y}-{str(y + 1)[2:]}": y for y in (2024, 2025, 2026)}


def reported(field):
    return field.get("value_num") if field.get("value_status") == "reported" else None


def sections(numbers):
    # I3 class sections only. A blank bin is not a reported zero.
    if len(numbers) != 8 or not all(type(n) in (int, float) and 0 <= n <= 100_000
                                   and int(n) == n for n in numbers):
        return None
    if not numbers[-1] or sum(numbers[:-1]) != numbers[-1]:
        return None
    return list(map(int, numbers[:-1]))


def class_counts(fields, doc, history, year):
    raw = sections([reported(fields.get(f"I.30{i}", {})) for i in range(1, 9)])
    topics = [t for t in history.get("topics", []) if t["topic"] == "I3"]
    if not topics:
        return raw
    # Never bypass a review hold or a conflicting distribution.
    if len(topics) != 1 or history["year"] != doc["canonical_year"]:
        return None
    topic = topics[0]
    if topic["reason"] or topic["period"] not in (f"Fall {year}", f"Fall {year} term"):
        return None
    bins = [topic["fields"].get(k, {}) for k in BANDS]
    if any(b.get("status") != "Reported" for b in bins):
        return None
    counts = sections([b["value"] for b in bins])
    if not counts or (raw and raw != counts):
        return None
    # Some schools revise their published file in place. Keep the distribution
    # only if every section count and the total still agree in both copies.
    if Path(doc["source_storage_path"] or "").stem != history["pdf"] and raw != counts:
        return None
    if topic.get("share") is None or not math.isclose(sum(counts[:2]) / sum(counts), topic["share"]):
        return None
    return counts


def indexed_fields(rows, docs):
    by_doc = defaultdict(dict)
    for row in rows:
        key = row["document_id"]
        doc = docs.get(key)
        if not doc:
            continue
        if any(doc[k] != row[k] for k in ("ipeds_id", "school_id", "canonical_year")):
            raise ValueError(f"Inconsistent source identity {key}")
        if row["year_start"] != EDITIONS[doc["canonical_year"]] or row["data_quality_flag"]:
            raise ValueError(f"Review field edition or quality {key}")
        if row["field_id"] in by_doc[key]:
            raise ValueError(f"Duplicate field {key} {row['field_id']}")
        by_doc[key][row["field_id"]] = row
    return by_doc


def reviewed(item):
    year = item["edition"]
    source = item["source"]
    url = urlsplit(source)
    if url.scheme != "https" or not (url.hostname or "").endswith(".edu") or url.username:
        raise ValueError("Expected an official https college report")
    counts = sections(item["counts"] + [item["total"]])
    fields = {k: {"value_num": v, "value_status": "reported"} for k, v in zip(AID_KEYS, item["firstYear"])}
    aid = parse_aid(fields, year)
    if (not counts or len(item["firstYear"]) != len(AID_KEYS) or not aid or
            len(aid) != 5 or item["aidYear"] != (year if item["estimated"] else year - 1)):
        raise ValueError(f"Invalid reviewed report {source}")
    return {
        "classes": dict(edition=year, source=source, counts=counts),
        "aid": dict(edition=year, source=source, **aid, year=item["aidYear"],
                    estimated=item["estimated"], academic=item["academic"]),
    }


def build(catalog, manifest, fields, history, manual):
    versions = Counter((m["ipeds_id"], m["canonical_year"]) for m in manifest)
    docs = {}
    for m in manifest:
        uid, label = m["ipeds_id"], m["canonical_year"]
        if (uid not in catalog or label not in EDITIONS or versions[uid, label] != 1
                or m["extraction_status"] != "extracted" or m["data_quality_flag"]
                or not re.fullmatch(r"[a-z0-9-]+", m["school_id"])):
            continue
        if m["document_id"] in docs:
            raise ValueError("Duplicate document")
        docs[m["document_id"]] = m
    grouped = indexed_fields(fields, docs)
    # C1 includes part-time students. Use as a plausibility bound only, never
    # as a denominator or as a way of guessing the H1 cohort year.
    enrolled = {}
    for key, doc in docs.items():
        # C.118 in 2024–25 is the admitted count. The form changed in 2025.
        field = "C.119" if doc["canonical_year"] == "2024-25" else "C.118"
        n = reported(grouped[key].get(field, {}))
        if n and n > 0:
            enrolled[doc["ipeds_id"], EDITIONS[doc["canonical_year"]]] = n

    results = defaultdict(dict)
    for key, doc in sorted(docs.items(), key=lambda pair: pair[1]["canonical_year"]):
        uid, slug, label = doc["ipeds_id"], doc["school_id"], doc["canonical_year"]
        year = EDITIONS[label]
        source = f"https://www.quadfile.org/schools/{slug}/{label}"
        rows = grouped[key]
        counts = class_counts(rows, doc, history.get(slug, {}).get(key, {}), year)
        if counts:
            results[uid]["classes"] = dict(edition=year, source=source, counts=counts)
        aid = parse_aid(rows, year)
        if not aid:
            continue
        sizes = [enrolled.get((uid, y)) for y in (year, year - 1)]
        if not any(n and 0.9 * n <= aid["cohort"] <= 1.1 * n for n in sizes):
            continue
        criterion = rows.get("H.1401", {})
        if (aid.get("nonNeedCount") and criterion.get("value_status") == "reported"
                and criterion.get("value_bool") is True):
            aid["academic"] = True
        results[uid]["aid"] = dict(edition=year, source=source, **aid)

    # A direct review wins within its edition. Keep newer verified reports.
    for uid, item in manual.items():
        if uid not in catalog:
            raise ValueError(f"Unknown reviewed campus {uid}")
        for section, value in reviewed(item).items():
            if results[uid].get(section, {}).get("edition", 0) <= value["edition"]:
                results[uid][section] = value
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--write", action="store_true")
    mode.add_argument("--check", action="store_true")
    args = parser.parse_args()
    history = (args.directory / "history.json").read_bytes()
    if hashlib.sha256(history).hexdigest() != DIGEST:
        parser.error("Reviewed history has changed")

    def read(name):
        return json.loads((args.directory / (name + ".json")).read_text(encoding="utf-8"))

    catalog = json.loads((COLLEGES / "ipeds-offerings.json").read_text())["programs"]
    data = build(catalog, read("manifest_cds"), read("fields") + read("enrolled"), json.loads(history),
                 json.loads((HERE / "reviewed.json").read_text(encoding="utf-8")))
    print(f"Matched {len(data)} of {len(catalog)} campuses")
    for section in ("classes", "aid"):
        years = Counter(r[section]["edition"] for r in data.values() if section in r)
        print(section, sum(years.values()), dict(sorted(years.items())))
    if not data:
        parser.error("No matches")
    output = "{\n" + ",\n".join(f'  "{uid}": ' + json.dumps(data[uid], sort_keys=True, separators=(",", ":"))
                                   for uid in sorted(data)) + "\n}\n"
    if args.write:
        OUT.write_text(output, encoding="utf-8")
    elif args.check and (not OUT.exists() or OUT.read_text(encoding="utf-8") != output):
        parser.error("Snapshot differs. Review inputs, exclusions and coverage before writing.")


if __name__ == "__main__":
    main()
