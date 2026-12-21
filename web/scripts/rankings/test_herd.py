"""Offline tests. Run python3 -B -m unittest discover -s scripts/rankings."""

import io
import unittest
from unittest.mock import patch

from import_herd import Published, Total, download, read_totals, reconcile


class HerdTests(unittest.TestCase):
    def test_preserves_published_ties_even_when_other_schools_are_excluded(self):
        table = [Published(1, 5000, False), Published(1, 5000, True), Published(3, 300, False)]
        totals = [
            Total("a", "", 5000, False),
            Total("b", "123456", 300, False),
            Total("c", "123457", 5000, True),
        ]
        self.assertEqual(reconcile(table, totals, {"123456", "123457"}), [
            {"unitId": 123456, "rank": 3, "tied": False, "value": 300000, "estimated": False},
            {"unitId": 123457, "rank": 1, "tied": True, "value": 5000000, "estimated": True},
        ])

    def test_excludes_missing_ambiguous_malformed_and_out_of_catalog_ids(self):
        ids = ["", "111111", "111111", "123", "222222"]
        table = [Published(1, 500, False)] * len(ids)
        totals = [Total(str(i), key, 500, False) for i, key in enumerate(ids)]
        self.assertEqual(reconcile(table, totals, {"", "111111", "123"}), [])

    def test_checks_full_frequencies_and_flags_before_filtering(self):
        table = [Published(1, 600, False), Published(1, 600, True), Published(3, 400, True)]
        common = [Total("a", "123456", 600, False), Total("b", "123457", 400, True)]
        for bad in [[], [Total("c", "", 600, False)], [Total("c", "", 400, True)]]:
            with self.assertRaisesRegex(ValueError, "imputation"):
                reconcile(table, common + bad, {"123456"})

    def test_rejects_inconsistent_ranks_and_duplicate_respondents(self):
        totals = [Total("a", "123456", 700, False), Total("b", "123457", 700, False)]
        table = [Published(1, 700, False), Published(2, 700, False)]
        with self.assertRaisesRegex(ValueError, "ties"):
            reconcile(table, totals, {"123456"})
        with self.assertRaisesRegex(ValueError, "duplicate"):
            reconcile(table, [totals[0], totals[0]], {"123456"})

    def test_form_selection_and_validation(self):
        csv = ("inst_id,ipeds_unitid,questionnaire_no,row,column,year,data,status,inst_name_long\n"
               "0001,123456,01.a,Federal government,,2025,110,,Test University\n"
               "0001,123456,01.g,Total,,2025,235,i,Test University\n")
        self.assertEqual(list(read_totals(io.StringIO(csv), 2025)), [Total("0001", "123456", 235, True, "Test University")])
        for invalid in [csv.replace("2025", "2024"), csv.replace(",i,", ",unknown,")]:
            with self.assertRaises(ValueError):
                list(read_totals(io.StringIO(invalid), 2025))

    def test_history_retains_only_original_verified_values_and_ranks(self):
        # The unmatched institution still counts toward the published ranks.
        original = [Published(1, 900, True, "Other U."), Published(2, 700, False, "Example U.")]
        total = Total("0001", "123456", 700, False, "Example University")
        latest = ([Published(1, 850, True, "EXAMPLE U.")],
                  [Total("0001", "123456", 850, True, "Example  University")])
        self.assertEqual(reconcile(original, [total], {"123456"}, latest), [
            {"unitId": 123456, "rank": 2, "tied": False, "value": 700000, "estimated": False},
        ])
        for changed in [
            total._replace(institution="0002"), total._replace(unit_id="123457"),
            total._replace(name="Example U."), total._replace(thousands=701),
            total._replace(estimated=True),
        ]:
            self.assertEqual(reconcile(original, [changed], {"123456", "123457"}, latest), [])
        renamed = [original[0], original[1]._replace(name="Example University")]
        self.assertEqual(reconcile(renamed, [total], {"123456"}, latest), [])

    def test_history_rejects_ambiguous_totals_in_either_release(self):
        published = Published(1, 700, False, "Example U.")
        total = Total("1", "123456", 700, False, "Example University")
        distinct = ([published], [total])
        ambiguous = (
            [published, published._replace(name="Other U.")],
            [total, Total("2", "123457", 700, False, "Other University")],
        )
        self.assertEqual(reconcile(*ambiguous, {"123456"}, distinct), [])
        self.assertEqual(reconcile(*distinct, {"123456"}, ambiguous), [])

    def test_rejects_changed_sources(self):
        with patch("urllib.request.urlopen", return_value=io.BytesIO(b"changed")):
            with self.assertRaisesRegex(ValueError, "Source changed"):
                download("https://example.org/table.xlsx", "unmatched")


if __name__ == "__main__":
    unittest.main()
