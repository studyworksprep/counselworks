"""Local extraction of the 2027 public, program and social mobility lists."""

import re
from collections import Counter, defaultdict
from unicodedata import normalize

from pymupdf import TEXT_PRESERVE_LIGATURES


# One-based PDF pages and independently counted rows in the printed tables.
# Counts describe the printed excerpt, not the full population surveyed.
_TABLES = (
    ("Public National Universities", (49,), 31, 0),
    ("Undergraduate Business", (76, 77), 198, 13),
    ("Undergraduate Engineering (Bachelor's or Master's)", (78,), 54, 5),
    ("Undergraduate Engineering (Doctorate)", (79,), 71, 12),
    ("Undergraduate Computer Science", (80, 81), 234, 8),
    ("Undergraduate Nursing", (82, 83), 287, 0),
)


def _lines(page, number):
    """Read each section down each column, including cross-column continuations."""
    spans = [s for block in page.get_text("dict", flags=TEXT_PRESERVE_LIGATURES)["blocks"]
             for line in block.get("lines", []) for s in line["spans"]]
    headings = {s["text"].strip(): s["origin"][1] for s in spans}
    social = 84 <= number <= 87
    pitch, left = (122.5, 30) if number == 49 else (164, 30 if number % 2 else 35)
    if social:
        pitch, top = 246, 0
    else:
        heading = "The Top 31 Public National Universities" if number == 49 else "Top Programs"
        top = headings[heading]
    split = headings.get("Best in the Specialties", page.rect.height)
    lines = defaultdict(list)
    for span in spans:
        x, y = span["origin"]
        text = span["text"].strip()
        header = social and (span["font"], round(span["size"], 1)) in {
            ("NewSpirit-SemiBold", 14), ("A3GothicHed-Regular", 7)}
        if not header and (span["size"] < 6.6 or not span["font"].startswith("A2Gothic-")):
            continue
        if y <= top or not text or text == "(*Public)":
            continue
        lines[y > split, int((x - left) // pitch), round(y)].append((x, span))
    for (specialty, col, _), parts in sorted(lines.items()):
        yield specialty, col, [s for _, s in sorted(parts, key=lambda item: item[0])]


def _page_rows(page, number, category):
    rows = []
    topic = ""
    for specialty, col, spans in _lines(page, number):
        first = spans[0]
        token = first["text"].strip()
        if specialty and round(first["size"], 1) == 8:
            topic = topic + token if topic.endswith("/") else token
            continue
        if not re.fullmatch(r"\d+\.", token):
            # Only the four-column public table uses multi-line campus names.
            if number != 49 or not rows or col != last_col or first["font"] != "A2Gothic-Bold":
                raise ValueError(f"Unexpected row on PDF page {number}")
            prev = rows[-1]["name"]
            rows[-1]["name"] = prev + ("" if prev.endswith(("–", "-")) else " ") + token
            continue
        if specialty != bool(topic) or topic.endswith("/"):
            raise ValueError(f"Missing specialty heading on PDF page {number}")
        label = f"{category} / {topic.title()}" if topic else category
        rows.append(_entry(spans, number, label))
        last_col = col
    return rows


def _entry(spans, number, category):
    token = spans[0]["text"].strip()
    if (not re.fullmatch(r"\d+\.", token) or len(spans) < 2
            or spans[1]["font"] != "A2Gothic-Bold"):
        raise ValueError(f"Malformed ranked entry on PDF page {number}")
    # Regular type may include a business school, state and peer score.
    # The PDF includes a spurious space after some fi/fl ligatures.
    text = re.sub(r"(?<=[ﬁﬂ]) (?=[a-z])", "", spans[1]["text"])
    name = " ".join(normalize("NFKC", text).rstrip(" *").split())
    state = re.search(r"\(([A-Z]{2})\)", " ".join(s["text"] for s in spans[2:]))
    return dict(name=name, state=state[1] if state else "", category=category,
                rank=int(token[:-1]), page=number, band="")


def social_tables(doc):
    """Read the two-column Pell-based rankings, retaining each region."""
    groups = defaultdict(list)
    cohort = region = ""
    for number in range(84, 88):
        for _, _, spans in _lines(doc[number - 1], number):
            first = spans[0]
            if first["font"] == "NewSpirit-SemiBold":
                cohort, region = first["text"].strip(), ""
            elif first["font"] == "A3GothicHed-Regular":
                region = first["text"].strip().title()
            else:
                label = "Social Mobility / " + cohort + (" / " + region if region else "")
                groups[label].append(_entry(spans, number, label))
    if [len(group) for group in groups.values()] != [99, 106, 42, 40, 42, 40, 20, 20, 20, 20]:
        raise ValueError("Changed social mobility layout")
    return _validate(groups)


def program_tables(doc):
    """Return rank candidates with ties counted over entire lists, across pages."""
    groups = defaultdict(list)
    for label, pages, size, specialties in _TABLES:
        topics = set()
        for number in pages:
            for row in _page_rows(doc[number - 1], number, label):
                groups[row["category"]].append(row)
                topics.add(row["category"])
        if len(groups[label]) != size or len(topics) != 1 + specialties:
            raise ValueError(f"Changed table layout for {label}")
        if any(len(groups[topic]) < 5 or groups[topic][-1]["rank"] > 5 for topic in topics - {label}):
            raise ValueError(f"Incomplete specialty results for {label}")
    return _validate(groups)


def _validate(groups):
    for label, rows in groups.items():
        counts = Counter(row["rank"] for row in rows)
        if len({(r["name"], r["state"]) for r in rows}) != len(rows):
            raise ValueError(f"Duplicate campus in {label}")
        previous = None
        for position, row in enumerate(rows, 1):
            if not row["name"] or row["rank"] not in (previous, position):
                raise ValueError(f"Inconsistent placement in {label} at row {position}")
            previous = row["rank"]
            row["tied"] = counts[previous] > 1
    return [item for rows in groups.values() for item in rows]
