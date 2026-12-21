"""Read-only release monitor. Never approves an edition or republishes data."""
import datetime
import json
import re
import sys
import urllib.request

from import_herd import COLLEGES

# Only check the publishers with a public annual download. Commercial lists
# receive date-based review reminders and must be checked by an editor.
INDEXES = {
    ("NSF · NCSES", "herd"): (
        "https://ncses.nsf.gov/surveys/higher-education-research-development",
        r"higher-education-research-development/(20[0-9]{2})\b",
    ),
    ("Washington Monthly", "public-value"): (
        "https://washingtonmonthly.com/college-guide/",
        r"\b(20[0-9]{2})-college-guide/",
    ),
}


def download(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Counselworks/1.0 (weekly release check)"})
    with urllib.request.urlopen(request, timeout=25) as response:
        return response.read(2_000_000).decode("utf-8")


def review(editions, today, fetch=download):
    seen = set()
    for item in sorted(editions, key=lambda row: row["published"], reverse=True):
        key = (item["provider"], item["series"], item.get("program"))
        if key in seen:
            continue
        seen.add(key)
        label = f'{item["provider"]} / {item["title"]} ({item["edition"]})'
        if item["reviewBy"] <= today:
            yield f'{label} needs an annual methodology and permissions review. {item["methodology"]}'
        index = INDEXES.get(key[:2])
        if not index:
            continue
        url, pattern = index
        try:
            years = re.findall(pattern, fetch(url))
        except (OSError, UnicodeError) as error:
            yield f"{label} could not check {url} ({error})"
            continue
        if not years:
            yield f"{label} could not identify the latest release at {url}"
        elif max(years) != item["edition"][-4:]:
            yield f"{label} release year changed to {max(years)} at {url}. Review before import."


def main():
    editions = json.loads((COLLEGES / "rankings/editions.json").read_text(encoding="utf-8"))
    today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    issues = list(review(editions, today))
    for message in issues:
        print(message, file=sys.stderr)
    if issues:
        sys.exit(1)
    print(f"{today} ranking release checks passed. No reviews due.")


if __name__ == "__main__":
    main()
