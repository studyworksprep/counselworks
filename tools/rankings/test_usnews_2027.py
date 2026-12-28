"""Synthetic checks and a local integration test for the private edition."""
import unittest

import usnews_2027 as audit
from usnews_national import _check_order


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.schools = {
            1: dict(name="East College", state="FL", domain="east.edu", city="Bay", aliases=[]),
            2: dict(name="West College", state="FL", domain="west.edu", city="Bay", aliases=[]),
            3: dict(name="East College", state="GA", domain="eastga.edu", city="Hill", aliases=[]),
        }
        self.entry = dict(self.schools[1], unitid=1, page=155, category=audit.LAC, rank=7,
                          status="numbered", basis="name+domain")
        self.row = dict(name="East College", state="FL", unitid=1, page=50, rank=7,
                        category=audit.LAC, band="", tied=True, basis="unique label")

    def test_conflicting_name_and_host(self):
        rows = [dict(self.entry, domain="west.edu"), dict(self.entry, state="")]
        audit.link_directory(rows, self.schools)
        self.assertEqual([r["unitid"] for r in rows], [None, None])

    def test_ambiguous_school_requires_state(self):
        rows = [dict(self.row, state=""), self.row]
        audit.link_tables(rows, self.schools, [])
        self.assertEqual([r["unitid"] for r in rows], [None, 1])

    def test_duplicate_school_in_one_table(self):
        rows = [self.row, dict(self.row, rank=8)]
        audit.link_tables(rows, self.schools, [])
        self.assertEqual([r["basis"] for r in rows], ["duplicate", "duplicate"])

    def test_two_main_categories_for_one_school(self):
        with self.assertRaises(ValueError):
            audit.reconcile({1: self.entry}, [self.entry], [self.row, dict(self.row, category=audit.NU)], [])

    def test_overall_must_agree_before_supplements_are_exported(self):
        other = dict(self.row, category="Specialty", rank=2)
        for change in ({"category": audit.NU}, {"rank": 8}, {"rank": None, "band": "6-9"}):
            with self.subTest(change=change):
                rows, held = audit.reconcile({1: self.entry}, [self.entry], [dict(self.row, **change)], [other])
                self.assertFalse(rows)
                self.assertTrue(held)
        rows, held = audit.reconcile({1: self.entry}, [self.entry], [self.row], [other])
        self.assertFalse(held)
        self.assertEqual([r["support"] for r in rows], ["table + directory", "table only"])
        self.assertEqual([r["directory_pdf_page"] for r in rows], [155, ""])

    def test_ties_continue_across_pages(self):
        rows = [dict(rank=rank, page=page) for rank, page in [(1, 50), (1, 52), (3, 52)]]
        _check_order(rows, 4, audit.LAC)
        self.assertEqual([r["tied"] for r in rows], [True, True, False])
        with self.assertRaises(ValueError):
            _check_order(rows[1:], 4, audit.LAC)

    @unittest.skipUnless(audit.PDF.is_file(), "Local book unavailable")
    def test_edition(self):
        pilot, report = audit.audit()
        baseline = [r for r in pilot if r["directory_pdf_page"]]
        self.assertEqual(len({r["unitid"] for r in baseline}), report["discovery_size"])
        self.assertEqual(len(baseline), 250)
        self.assertEqual(report["secondary_rows"], 758)
        self.assertEqual(report["secondary_campuses"], 218)
        self.assertEqual(report["secondary_categories"], 46)
        self.assertTrue(all(r["rank"] > 0 and 1 <= r["pdf_page"] <= 276 for r in pilot))
