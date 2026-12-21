import unittest

from review import review


def sample(**options):
    return dict({
        "provider": "NSF · NCSES", "series": "herd", "edition": "FY 2025", "title": "Research",
        "published": "2026-11-24", "reviewBy": "2027-11-01", "methodology": "https://example.org",
    }, **options)


class ReleaseChecks(unittest.TestCase):
    def test_follows_latest_only_and_fails_on_drift(self):
        releases = [sample(edition="FY 2024", published="2025-12-23", reviewBy="2026-11-01"), sample()]
        def check(html):
            return list(review(releases, "2026-12-20", lambda _: html))
        self.assertEqual(check("/higher-education-research-development/2025"), [])
        self.assertIn("year changed to 2026", check("/higher-education-research-development/2026")[0])
        self.assertIn("could not identify", check("missing")[0])

    def test_commercial_guides_raise_review_reminders_without_fetching(self):
        due = list(review([sample(provider="Example")], "2027-11-01", self.fail))
        self.assertEqual(len(due), 1)
        self.assertIn("annual methodology", due[0])

    def test_missing_site_does_not_pass(self):
        def failure(_):
            raise OSError("timeout")
        issues = list(review([sample()], "2026-12-20", failure))
        self.assertIn("timeout", issues[0])
