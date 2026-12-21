import unittest
from xml.etree import ElementTree as ET

from import_monthly import RANKS, normalize_sheet, read_workbook, sheet_rows


def campus(unit, rank):
    return {"A": unit, "C": "Same Name", **{col: str(rank) for col in RANKS}}


class MonthlyTest(unittest.TestCase):
    def test_full_field_ties_and_exact_ids_per_category(self):
        rows = [campus("111111", 1), campus("222222", 2), campus("333333", 3)]
        rows[1]["AD"] = "1"
        ids, categories = normalize_sheet(rows, {222222, 444444})
        self.assertEqual(ids, {111111, 222222, 333333})
        self.assertEqual(categories["Rank"], {
            "fieldSize": 3, "entries": [{"unitId": 222222, "rank": 2, "tied": False}],
        })
        self.assertEqual(categories["Service rank"]["entries"], [
            {"unitId": 222222, "rank": 1, "tied": True}
        ])

    def test_reject_malformed_rows_even_outside_catalog(self):
        for invalid in ({"A": "111111"}, {"A": "22222"}, {"A": "22222x"}, {"C": ""},
                        {"AD": ""}, {"B": "2.5"}, {"AA": "0"}, {"AC": "3"}):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                normalize_sheet([campus("111111", 1), {**campus("222222", 2), **invalid}], {111111})

    def test_reject_missing_positions_after_tie(self):
        with self.assertRaises(ValueError):
            normalize_sheet([campus("111111", 1), campus("222222", 1), campus("333333", 2)], set())

    def test_reject_unreviewed_source_or_layout(self):
        with self.assertRaisesRegex(ValueError, "Unrecognized"):
            read_workbook(b"new edition", set())
        with self.assertRaisesRegex(ValueError, "columns"):
            list(sheet_rows(ET.fromstring("<sheet><row/><row/></sheet>"), []))


if __name__ == "__main__":
    unittest.main()
