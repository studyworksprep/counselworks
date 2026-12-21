import unittest

from aid import parse_aid


def sample(**changes):
    fields = {"201": 100, "203": 70, "204": 60, "205": 45, "208": 30,
              "209": 0.875, "211": 12500, "2A01": 12, "2A02": 10000}
    fields.update(changes)
    return {"H." + key: {"value_status": "reported", "value_num": value,
                         "value_text": str(value)}
            for key, value in fields.items() if value is not None}


class AidTests(unittest.TestCase):
    def test_full_cohort_and_award_definitions(self):
        data = sample(**{"211": 12500.5, "2A02": 9999.56})
        data["H.101"] = {"value_text": "2025-2026 estimated", "value_status": "reported"}
        data["H.209"]["value_text"] = "87.50%"
        self.assertEqual(parse_aid(data, 2025), {
            "cohort": 100, "needMet": 87.5, "needGrant": 12501,
            "nonNeedCount": 12, "nonNeedGrant": 10000,
        })
        self.assertIsNone(parse_aid(data, 2023))

    def test_no_recovery_from_bad_or_missing_counts(self):
        for bad in [None, 0, -5, 100.25, float("nan"), float("inf"), "100", True]:
            with self.subTest(bad=bad):
                self.assertIsNone(parse_aid(sample(**{"201": bad}), 2025))
        for key in ("H.201", "H.203", "H.204", "H.205", "H.208"):
            data = sample()
            data[key]["value_status"] = "parse_error"
            self.assertIsNone(parse_aid(data, 2024))

    def test_shifted_columns(self):
        for key, value in [("203", 110), ("204", 71), ("205", 65), ("208", 61)]:
            self.assertIsNone(parse_aid(sample(**{key: value}), 2025))

    def test_percentage_unit_and_consistency(self):
        for text in ("87.5", "87.5%", "0.875"):
            data = sample()
            data["H.209"]["value_text"] = text
            self.assertEqual(parse_aid(data, 2024)["needMet"], 87.5)
        for bad in [None, 87.5, 1.01, 0.44, -1]:
            data = parse_aid(sample(**{"209": bad}), 2025)
            self.assertNotIn("needMet", data)
            self.assertIn("needGrant", data)
        self.assertEqual(parse_aid(sample(**{"209": 1}), 2025)["needMet"], 100)
        self.assertLess(parse_aid(sample(**{"209": 0.99999}), 2025)["needMet"], 100)
        self.assertEqual(parse_aid(sample(**{"209": 0.53, "208": 32}), 2025)["needMet"], 53)

    def test_disjoint_non_need_recipients(self):
        for recipients, amount in [(31, 100), (0, 5000), (5, 0), (None, 5000)]:
            data = parse_aid(sample(**{"2A01": recipients, "2A02": amount}), 2025)
            self.assertNotIn("nonNeedCount", data)
            self.assertNotIn("nonNeedGrant", data)
            self.assertIn("needMet", data)

    def test_no_fabricated_averages_or_zeros(self):
        data = parse_aid(sample(**{"205": 0, "2A01": 0, "2A02": None}), 2026)
        self.assertEqual(data, {"cohort": 100, "nonNeedCount": 0, "needMet": 87.5})
        data = parse_aid(sample(**{"211": 900000, "2A02": None}), 2025)
        self.assertEqual(data, {"cohort": 100, "nonNeedCount": 12, "needMet": 87.5})
        self.assertIsNone(parse_aid(sample(**{"205": 0, "204": 0, "208": 0, "2A01": None}), 2025))

    def test_raw_contradiction_or_missing_status(self):
        for invalid in ["100 347", "100%", "$100", "1,00"]:
            data = sample()
            data["H.201"]["value_text"] = invalid
            self.assertIsNone(parse_aid(data, 2025))
        data = sample()
        data["H.211"]["value_status"] = "not_applicable"
        data["H.209"]["value_text"] = "65%"
        self.assertEqual(parse_aid(data, 2025), {
            "cohort": 100, "nonNeedGrant": 10000, "nonNeedCount": 12,
        })
