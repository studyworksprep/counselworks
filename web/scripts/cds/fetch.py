"""Save just the public Quadfile inputs needed for the CDS refresh outside the checkout."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

# Common Data Set extracts from Quadfile (https://www.quadfile.org), CC BY 4.0
# https://creativecommons.org/licenses/by/4.0/ . See docs/CDS_REFRESH.md for changes.
REVISION = "a3272d50267fc4f38c56748360c04d83095f5692"
HISTORY = f"https://raw.githubusercontent.com/bolewood/quadfile/{REVISION}/web/src/data/cds-history.json"
DIGEST = "5a5dc2c15ec8611aa571c499de76e6413e12197cc75268d10bd7591cb30be039"
API = "https://api.quadfile.org/rest/v1/"
CLIENT = {"User-Agent": "Counselworks/1.0 (+https://counselworks.io)", "X-Quadfile-Client": "Counselworks-CDS"}
IDENTITY = "document_id,ipeds_id,school_id,canonical_year"
FIELDS = ("H.101,H.201,H.203,H.204,H.205,H.208,H.209,H.211,H.2A01,H.2A02,H.1401,"
          "I.301,I.302,I.303,I.304,I.305,I.306,I.307,I.308")
QUERIES = {
    "fields": (f"cds_fields?field_id=in.({FIELDS})&sub_institutional=is.null&year_start=gte.2024"
               f"&select={IDENTITY},year_start,field_id,value_num,value_text,value_bool,value_status,data_quality_flag"
               "&order=document_id.asc,field_id.asc"),
    "enrolled": ("cds_fields?field_id=in.(C.118,C.119)&sub_institutional=is.null&year_start=gte.2024"
                 f"&select={IDENTITY},year_start,field_id,value_num,value_status,data_quality_flag"
                 "&order=document_id.asc,field_id.asc"),
    "manifest_cds": ("cds_manifest?canonical_year=in.(2023-24,2024-25,2025-26,2026-27)"
                     "&participation_status=eq.published&removed_at=is.null&sub_institutional=is.null"
                     f"&select={IDENTITY},data_quality_flag,extraction_status,source_storage_path"
                     "&order=document_id.asc"),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    directory = parser.parse_args().directory
    key = os.environ.get("QUADFILE_ANON_KEY")
    if not key:
        parser.error("Set QUADFILE_ANON_KEY to the public read-only key at https://www.quadfile.org/api")
    directory.mkdir(parents=True, exist_ok=False)
    with urlopen(Request(HISTORY, headers=CLIENT), timeout=90) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Unexpected reviewed history digest")
    (directory / "history.json").write_bytes(data)
    headers = {**CLIENT, "apikey": key, "Authorization": "Bearer " + key}
    for name, query in QUERIES.items():
        rows = []
        while True:
            url = API + query + f"&limit=1000&offset={len(rows)}"
            with urlopen(Request(url, headers=headers), timeout=60) as response:
                batch = json.load(response)
            if not isinstance(batch, list):
                raise ValueError("Unexpected response")
            if not batch:
                break
            rows.extend(batch)
        (directory / f"{name}.json").write_text(json.dumps(rows, separators=(",", ":")), encoding="utf-8")
        print(name, len(rows))


if __name__ == "__main__":
    main()
