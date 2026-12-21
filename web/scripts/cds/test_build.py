import json
import unittest

from build import HERE, AID_KEYS, BANDS, build, class_counts, reviewed, sections

DOC = dict(ipeds_id="100001", school_id="test", document_id="a", canonical_year="2025-26",
           data_quality_flag=None, extraction_status="extracted", source_storage_path="test/hash.pdf")
NUMBERS = [3, 3, 2, 0, 0, 1, 1, 10]


def rows(doc, values):
    return [dict(doc, field_id=k, value_num=v, value_status="reported",
                 year_start=int(doc["canonical_year"][:4])) for k, v in values.items()]


def sizes(doc=DOC, values=NUMBERS):
    return rows(doc, dict(zip([f"I.30{i}" for i in range(1, 9)], values)))


def aid(doc=DOC, enrolled="C.118"):
    data = dict(zip(AID_KEYS, [100, 45, 40, 30, 20, 0.85, 6000, 8, 4000]))
    data[enrolled] = 101
    return rows(doc, data)


def run(docs, fields):
    return build({"100001"}, docs, fields, {}, {})


class ImportTests(unittest.TestCase):
    def test_all_seven_reported_bins_and_total_required(self):
        self.assertEqual(sections(NUMBERS), NUMBERS[:-1])
        for v in (None, False, -1, 1.5, "0"):
            self.assertIsNone(sections([v] + NUMBERS[1:]))
        for values in (NUMBERS[1:], [0] * 8, NUMBERS[:-1] + [12]):
            self.assertIsNone(sections(values))
        self.assertFalse(run([DOC], sizes()[1:] + rows(DOC, {"I.309": 3})))

    def test_review_holds_and_conflicts(self):
        topic = dict(topic="I3", period="Fall 2025", reason=None, share=0.6,
                     fields={k: dict(value=v, status="Reported") for k, v in zip(BANDS, NUMBERS)})
        history = dict(year="2025-26", pdf="hash", topics=[topic])
        fields = {f["field_id"]: f for f in sizes()}
        self.assertEqual(class_counts({}, DOC, history, 2025), NUMBERS[:-1])
        self.assertIsNone(class_counts({}, DOC, dict(history, pdf="old"), 2025))
        self.assertEqual(class_counts(fields, DOC, dict(history, pdf="old"), 2025), NUMBERS[:-1])
        for change in [dict(period="Fall 2024"), dict(reason="review"), dict(share=0.5)]:
            self.assertIsNone(class_counts(fields, DOC, dict(history, topics=[dict(topic, **change)]), 2025))
        fields["I.301"]["value_num"] = 2
        fields["I.302"]["value_num"] = 4
        self.assertIsNone(class_counts(fields, DOC, history, 2025))

    def test_exact_unambiguous_campuses_only(self):
        for change in [dict(ipeds_id="100002"), dict(data_quality_flag="low_coverage"),
                       dict(extraction_status="failed"), dict(school_id="../campus"),
                       dict(canonical_year="2023-24")]:
            self.assertFalse(run([dict(DOC, **change)], sizes()))
        self.assertFalse(run([DOC, dict(DOC, document_id="b")], sizes()))
        with self.assertRaises(ValueError):
            run([DOC], sizes() + sizes())
        with self.assertRaises(ValueError):
            run([DOC], sizes(dict(DOC, ipeds_id="100002")))

    def test_enrollment_field_changed_and_editions_are_independent(self):
        prior = dict(DOC, canonical_year="2024-25", document_id="prior")
        self.assertFalse(run([prior], aid(prior)))
        self.assertFalse(run([DOC], aid(DOC, "C.119")))
        data = run([DOC, prior], sizes() + aid(prior, "C.119"))["100001"]
        self.assertEqual(data["aid"]["edition"], 2024)
        self.assertNotIn("year", data["aid"])
        self.assertEqual(data["classes"]["edition"], 2025)
        self.assertNotIn("aid", run([DOC], sizes() + aid()[:-1] + rows(DOC, {"C.118": 500}))["100001"])

    def test_reviewed_sources_keep_actual_period_and_campus(self):
        manual = json.loads((HERE / "reviewed.json").read_text())
        uf = reviewed(manual["134130"])
        self.assertEqual(uf["aid"]["year"], 2024)
        self.assertEqual(uf["aid"]["cohort"], 7475)
        self.assertEqual(uf["classes"]["edition"], 2025)
        self.assertEqual(reviewed(manual["139658"])["aid"]["nonNeedCount"], 93)
        for changes in [dict(source="http://example.edu"), dict(aidYear=2021), dict(total=13)]:
            with self.assertRaises(ValueError):
                reviewed(dict(manual["134130"], **changes))
