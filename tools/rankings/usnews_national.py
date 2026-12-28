"""Read the two national league tables in the 2027 Best Colleges print edition.

Pass a PyMuPDF document. Page numbers are one-based PDF locators. The
opening spreads show names only on the left. The physical layout, including
the alphabetical bands, is specific to this edition.
"""
import re
from itertools import groupby

# Category, numbered pages, page with band, band name x-position, total rows.
# Page 47 is an ad. The separate public list on page 49 starts at x=43.
_TABLES = (
    ("National Universities", (40, 42, 43, 44, 45, 46, 48), 49, 35, 420),
    ("National Liberal Arts Colleges", (50, 52, 53, 54), 54, 40, 203),
)


def _rows(page, number, name_x, band=""):
    # Align spans by baseline instead of text extraction order. Superscript
    # footnotes and public/category-change marks are separate from the label.
    spans = [s for block in page.get_text("dict", flags=0)["blocks"]
             for line in block.get("lines", []) for s in line["spans"]
             if s["origin"][0] < 210 and s["size"] > 6]
    lines = {}
    for s in spans:
        x, y = s["origin"]
        text = s["text"].strip()
        row = lines.setdefault(round(y, 1), {})
        if s["font"] == "A2Gothic-Bold":
            if abs(x - name_x) < 0.5 and text and text[0].isalpha():
                row["name"] = text.rstrip("*†").strip()
            elif x < name_x and re.fullmatch(r"\d+\.", text):
                row["rank"] = int(text[:-1])
        elif re.fullmatch(r"\([A-Z]{2}\)", text):
            row["state"] = text[1:-1]
    for _, row in sorted(lines.items()):
        if "name" not in row:
            continue
        if ("rank" in row) == bool(band):
            raise ValueError(f"Unexpected rank field on PDF page {number}")
        yield dict(page=number, name=row["name"], state=row.get("state", ""),
                   rank=row.get("rank"), band=band)


def _check_order(numbered, start, category):
    # A tied group consumes one position per school, even across pages.
    expected = 1
    gaps = []
    for rank, group in groupby(numbered, key=lambda row: row["rank"]):
        rows = list(group)
        if rank != expected:
            gaps.append((rows[0]["page"], expected, rank))
        for row in rows:
            row["tied"] = len(rows) > 1
        expected = rank + len(rows)
    # The original table on PDF page 46 skips one position after a tie.
    # Preserve the printed values and reject any additional discontinuity.
    allowed = [(46, 327, 328)] if category == "National Universities" else []
    if gaps != allowed or expected != start:
        raise ValueError(f"{category} rank sequence changed: {gaps}, next position {expected}")


def national_tables(doc):
    """Return exact printed positions or a band, never an estimated position."""
    results = []
    for category, pages, last, band_x, count in _TABLES:
        numbered = [row for n in pages for row in _rows(doc[n - 1], n, 46 if n % 2 else 51)]
        page = doc[last - 1]
        match = re.search(r"SCHOOLS RANKED (\d+) THROUGH (\d+) ARE LISTED HERE ALPHABETICALLY",
                          " ".join(page.get_text().split()))
        if not match:
            raise ValueError(f"Missing alphabetical band on PDF page {last}")
        start, end = map(int, match.groups())
        banded = list(_rows(page, last, band_x, f"{start}-{end}"))
        if len(banded) != end - start + 1 or len(numbered) + len(banded) != count:
            raise ValueError(f"Unexpected {category} row or band count")
        _check_order(numbered, start, category)
        for row in banded:
            row["tied"] = None
        rows = numbered + banded
        if len({(row["name"], row["state"]) for row in rows}) != count:
            raise ValueError(f"Duplicate {category} school and state")
        results.extend(dict(row, category=category) for row in rows)
    return results
