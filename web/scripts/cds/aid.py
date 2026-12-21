"""Normalize one CDS filing's first-time, full-time first-year H2 and H2A rows."""

import math
import re


def _number(fields, field_id):
    # Do not salvage raw text from withheld, missing or failed extractions.
    row = fields.get(field_id)
    if not row or row.get("value_status") != "reported":
        return None
    value = row.get("value_num")
    if type(value) not in (int, float) or not 0 <= value <= 150_000:
        return None
    text = row.get("value_text")
    if text is not None:
        # A spreadsheet may store a fraction where a PDF prints a percentage.
        if not isinstance(text, str):
            return None
        raw = text.strip()
        percentage = field_id == "H.209" and raw.endswith("%")
        if percentage:
            raw = raw[:-1].strip()
        if field_id in ("H.211", "H.2A02"):
            raw = raw.removeprefix("$").strip()
        if not re.fullmatch(r"(?:(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:[.][0-9]+)?|[.][0-9]+)", raw):
            return None
        number = float(raw.replace(",", ""))
        if field_id == "H.209" and (percentage or number > 1):
            number /= 100
        if not math.isclose(number, value, abs_tol=1e-6):
            return None
    return value


def _count(fields, field_id):
    value = _number(fields, field_id)
    return int(value) if value is not None and int(value) == value else None


def parse_aid(fields, year):
    """Return comparable evidence without inferring a reporting period from H.101.

    year identifies the supported form edition only. The aid cohort can be from
    a different year. One input dictionary must contain a single document.
    """
    if year not in (2024, 2025, 2026):
        return None
    cohort, need, aided, grants, full = (
        _count(fields, key) for key in ("H.201", "H.203", "H.204", "H.205", "H.208")
    )
    # Require the complete first-year count chain to detect shifted columns.
    if None in (cohort, need, aided, grants, full) or not cohort:
        return None
    if not (max(grants, full) <= aided <= need <= cohort):
        return None

    result = {}
    # Average share of demonstrated need met, not the share of students
    # receiving aid. Allow half a percentage point for whole-percent rounding.
    fraction = _number(fields, "H.209")
    if aided and fraction is not None and fraction <= 1:
        if full / aided <= fraction + 0.005 and (not grants or fraction > 0):
            # Only an exact reported 1.0 supports a full-need average.
            percent = round(fraction * 100, 2)
            result["needMet"] = fraction * 100 if percent == 100 and fraction < 1 else percent

    grant = _number(fields, "H.211")
    if grants and grant and grant >= 1:
        result["needGrant"] = int(grant + 0.5)

    # H2A covers institutional non-need grants to students with no financial
    # need, excluding athletics and tuition benefits. It excludes students
    # counted in H2c, even when they received a non-need award.
    recipients = _count(fields, "H.2A01")
    amount = _number(fields, "H.2A02")
    if recipients is not None and recipients + need <= cohort:
        if recipients == 0 and amount in (None, 0):
            result["nonNeedCount"] = 0
        elif recipients > 0 and (amount is None or amount >= 1):
            result["nonNeedCount"] = recipients
            if amount is not None:
                result["nonNeedGrant"] = int(amount + 0.5)
    return {"cohort": cohort, **result} if result else None
