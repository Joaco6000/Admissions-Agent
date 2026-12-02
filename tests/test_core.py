"""Core tests cover scoring, provenance boundaries, and meaningful input failures."""

import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from admissions_agent import core


class CoreTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.data_dir = Path(self.temporary.name)
        self.patch = patch.object(core, "DATA_DIR", self.data_dir)
        self.patch.start()
        self.addCleanup(self.patch.stop)
        self.addCleanup(self.temporary.cleanup)
        self.write_data("essay_references.json", {"items": []})
        self.write_data("institution_facts.json", {
            "institutions": [{
                "key": "mit", "name": "Massachusetts Institute of Technology", "aliases": ["MIT"],
                "statistics": [
                    {"cycle": "test-cycle", "entry_type": "first_year", "applicant_group": "all", "admission_rate_percent": 5, "source_url": "https://example.edu/all"},
                    {"cycle": "test-cycle", "entry_type": "first_year", "applicant_group": "international", "admission_rate_percent": 2, "source_url": "https://example.edu/international"},
                ],
            }],
        })

    def write_data(self, name, data):
        (self.data_dir / name).write_text(json.dumps(data), encoding="utf-8")

    def payload(self):
        return {
            "profile": {"university": "MIT", "country": "Argentina", "entry_year": 2028, "entry_type": "first_year"},
            "essay": {"kind": "personal_statement", "text": "I learned to listen.\nThen I tried again.", "prompt": "Describe something you learned.", "max_words": 100},
        }

    def test_missing_sat_stays_missing_and_country_does_not_imply_status(self):
        result = core.prepare_assessment(self.payload())
        self.assertIsNone(result["input"]["profile"]["tests"]["sat_total"])
        self.assertEqual(result["input"]["profile"]["tests"]["status"], "unknown")
        self.assertEqual(result["profile_summary"]["applicant_group"], "unknown")
        self.assertEqual([s["applicant_group"] for s in result["reference_statistics"]], ["all"])
        self.assertTrue(result["essay_meta"]["scoring_allowed"])

    def test_probability_cannot_be_derived_from_high_scores_or_essay(self):
        payload = self.payload()
        payload["profile"]["tests"] = {"status": "provided", "sat_total": 1600, "sat_math": 800, "sat_reading": 800}
        payload["profile"]["grades"] = {"value": "10", "scale": "0 a 10"}
        result = core.prepare_assessment(payload)
        self.assertEqual(result["personal_probability"]["status"], "not_estimated")
        self.assertIsNone(result["personal_probability"]["range"])
        self.assertEqual(result["input"]["profile"]["grades"], {"value": "10", "scale": "0 a 10"})

    def test_aggregate_statistics_need_explicit_compatible_group(self):
        payload = self.payload()
        payload["profile"]["applicant_group"] = "international"
        result = core.prepare_assessment(payload)
        self.assertEqual(len(result["reference_statistics"]), 2)
        self.assertTrue(all(stat["comparison_scope"] == "group_reference_not_personal_probability" for stat in result["reference_statistics"]))
        payload["profile"]["entry_type"] = "transfer"
        self.assertEqual(core.prepare_assessment(payload)["reference_statistics"], [])

    def test_weighted_scoring_rounds_half_up_and_uses_supplied_weights(self):
        levels = {key: 0 for key in core.BASE_WEIGHTS}
        levels["reflection"] = 2
        score = core.weighted_score(levels)
        self.assertEqual(score["raw_total"], 12.5)
        self.assertEqual(score["total"], 13)
        fit = {item["id"]: item["weight"] for item in core.get_rubric("why_university")["criteria"]}
        self.assertEqual(core.weighted_score(levels, fit)["raw_total"], 15)
        self.assertEqual(core.weighted_score({key: 4 for key in core.BASE_WEIGHTS})["total"], 100)

    def test_scoring_rejects_incomplete_boolean_and_invalid_weights(self):
        with self.assertRaises(ValueError):
            core.weighted_score({"reflection": 4})
        levels = {key: 4 for key in core.BASE_WEIGHTS}
        levels["voice"] = True
        with self.assertRaises(ValueError):
            core.weighted_score(levels)
        with self.assertRaises(ValueError):
            core.weighted_score({"a": 3}, {"a": 99})

    def test_missing_prompt_prevents_total_but_preserves_original_essay(self):
        payload = self.payload()
        del payload["essay"]["prompt"]
        result = core.prepare_assessment(payload)
        self.assertFalse(result["essay_meta"]["scoring_allowed"])
        self.assertEqual(result["input"]["essay"]["text"], payload["essay"]["text"])
        self.assertIn("Without a prompt, prompt_fit must be null", result["evaluation_prompt"])

    def test_english_feedback_instructions_preserve_original_language_input(self):
        payload = self.payload()
        payload["essay"].update(
            text="Aprendí a escuchar.\nDespués volví a intentarlo.",
            prompt="Describí algo que aprendiste.",
        )
        result = core.prepare_assessment(payload)
        instructions, prompt_json = result["evaluation_prompt"].split("INPUT_JSON:\n", 1)
        self.assertIn("Write all feedback in clear English", instructions)
        self.assertIn("Preserve original essay quotes exactly", instructions)
        self.assertEqual(json.loads(prompt_json)["input"]["essay"], payload["essay"])
        self.assertEqual(result["input"]["essay"], payload["essay"])

    def test_empty_payload_is_a_valid_unscored_start(self):
        result = core.prepare_assessment({})
        self.assertEqual(result["essay_meta"]["word_count"], 0)
        self.assertFalse(result["essay_meta"]["scoring_allowed"])
        self.assertEqual(result["references"], [])
        self.assertEqual(result["reference_statistics"], [])

    def test_input_domain_and_type_validation(self):
        invalid_payloads = [
            [], {"profile": []}, {"essay": {"text": 42}},
            {"profile": {"tests": {"sat_total": 1700}}},
            {"profile": {"tests": {"act": 37}}},
            {"profile": {"tests": {"sat_math": True}}},
            {"profile": {"tests": {"sat_total": 1500, "sat_math": 800, "sat_reading": 800}}},
            {"profile": {"entry_year": "2028"}},
            {"profile": {"grades": {"value": float("nan")}}},
            {"profile": {"activities": "research"}},
            {"profile": {"activities": [None]}},
            {"essay": {"max_words": 0}},
            {"essay": {"kind": "invented_rubric"}},
            {"profile": {"tests": {"status": "not_taken", "act": 30}}},
        ]
        for payload in invalid_payloads:
            with self.subTest(payload=payload):
                with self.assertRaises(core.ValidationError) as caught:
                    core.prepare_assessment(payload)
                self.assertTrue(caught.exception.errors)

    def test_missing_and_broken_reference_files_do_not_invent_statistics(self):
        (self.data_dir / "institution_facts.json").write_text("{broken", encoding="utf-8")
        (self.data_dir / "essay_references.json").unlink()
        result = core.prepare_assessment(self.payload())
        self.assertEqual(result["reference_statistics"], [])
        self.assertEqual(result["references"], [])
        self.assertIsNone(result["personal_probability"]["range"])
        self.assertTrue(any(check["code"] == "reference_data_unavailable" for check in result["checks"]))

    def test_reference_retrieval_is_functional_and_diverse_by_author(self):
        items = []
        for index, (author, kind) in enumerate([
            ("One", "personal_statement"), ("One", "personal_statement"),
            ("Two", "personal_statement"), ("Three", "personal_statement"),
            ("Four", "personal_statement"), ("Five", "personal_statement"),
            ("Six", "personal_statement"), ("Unrelated", "pleasure"),
        ]):
            items.append({"id": str(index), "title": "Example " + str(index), "author": author,
                          "institution": "Example", "source_url": "https://example.edu/essays",
                          "essay_type": kind, "features": ["detail"]})
        refs = core.select_references({"items": items}, "personal_statement")
        self.assertEqual(len(refs), 5)
        self.assertEqual(len({r["author"] for r in refs}), 5)
        self.assertTrue(all(r["essay_type"] == "personal_statement" for r in refs))
        self.assertTrue(all(r["causal_admission_reason_known"] is False for r in refs))
        self.assertEqual(core.select_references({"items": items}, "other"), [])

    def test_same_url_different_authors_are_not_deduplicated(self):
        common = {"title": "Text", "institution": "Example", "source_url": "https://example.edu/collection", "essay_type": "challenge"}
        items = [dict(common, id="A", author="First"), dict(common, id="B", author="Second")]
        self.assertEqual(len(core.select_references({"items": items}, "challenge")), 2)

    def test_mit_alias_and_unknown_university_do_not_invent_facts(self):
        payload = self.payload()
        payload["profile"]["university"] = "M.I.T."
        result = core.prepare_assessment(payload)
        self.assertEqual(result["profile_summary"]["university_key"], "mit")
        self.assertEqual(len(result["reference_statistics"]), 1)
        payload["profile"]["university"] = "Universidad inventada"
        result = core.prepare_assessment(payload)
        self.assertIsNone(result["profile_summary"]["university_key"])
        self.assertEqual(result["reference_statistics"], [])

    def test_word_count_and_compliance_are_independent_of_scoring(self):
        payload = self.payload()
        payload["essay"]["text"] = "One\t two\nthree-four"
        payload["essay"]["max_words"] = 2
        original = copy.deepcopy(payload)
        result = core.prepare_assessment(payload)
        self.assertEqual(result["essay_meta"]["word_count"], 3)
        self.assertFalse(result["essay_meta"]["within_limit"])
        self.assertTrue(result["essay_meta"]["scoring_allowed"])
        self.assertEqual(payload, original)

    def test_statistics_arithmetic_preserves_original_scope_and_status(self):
        self.write_data("institution_facts.json", {"institutions": [{
            "key": "mit", "name": "Massachusetts Institute of Technology",
            "statistics": [{"applicants": 200, "admitted": 9, "applicant_group": "all",
                            "entry_type": "first_year", "status": "initial_offers",
                            "as_of": "example-date", "source_url": "https://example.edu/stats"}],
        }]})
        result = core.prepare_assessment(self.payload())
        statistic = result["reference_statistics"][0]
        self.assertEqual(statistic["admission_rate_percent"], 4.5)
        self.assertEqual(statistic["status"], "initial_offers")
        self.assertEqual(statistic["as_of"], "example-date")
        self.assertIsNone(result["personal_probability"]["range"])

    def test_required_testing_is_a_requirement_check_not_a_score_penalty(self):
        self.write_data("institution_facts.json", {"institutions": [{
            "key": "mit", "name": "Massachusetts Institute of Technology",
            "rules": {"first_year_test_policy": "sat_or_act_required",
                      "tests_source": "https://example.edu/testing"}, "statistics": [],
        }]})
        result = core.prepare_assessment(self.payload())
        self.assertTrue(any(check["code"] == "test_requirement_to_verify" for check in result["checks"]))
        self.assertTrue(result["essay_meta"]["scoring_allowed"])
        self.assertIsNone(result["input"]["profile"]["tests"]["sat_total"])

    def test_extracurricular_details_are_preserved_in_profile_and_prompt(self):
        payload = self.payload()
        activity = {
            "name": "Club de ciencias", "role": "Organizador", "duration": "Desde 2025",
            "contribution": "Construimos un sensor y compartimos resultados con el curso.",
            "category": "science_technology", "organization": "Colegio",
            "hours_per_week": 2.5, "weeks_per_year": 30,
        }
        payload["profile"]["activities"] = [activity]
        original = copy.deepcopy(payload)
        result = core.prepare_assessment(payload)
        self.assertEqual(payload, original)
        self.assertEqual(result["input"]["profile"]["activities"], [activity])
        self.assertEqual(result["profile_summary"]["activities"], [activity])
        prompt_data = json.loads(result["evaluation_prompt"].split("INPUT_JSON:\n", 1)[1])
        self.assertEqual(prompt_data["input"]["profile"]["activities"], [activity])
        self.assertIsNone(result["personal_probability"]["range"])

    def test_extracurricular_limits_and_optional_fields(self):
        empty = {"name": "", "role": "", "duration": "", "contribution": "", "category": "",
                 "organization": "", "hours_per_week": None, "weeks_per_year": None}
        self.assertEqual(core.prepare_assessment({"profile": {"activities": [empty]}})["input"]["profile"]["activities"], [])
        ten = core.prepare_assessment({"profile": {"activities": [{"name": str(i)} for i in range(10)]}})
        self.assertEqual(len(ten["input"]["profile"]["activities"]), 10)
        zero_hours = core.prepare_assessment({"profile": {"activities": [{"name": "Seasonal", "hours_per_week": 0}]}})
        self.assertEqual(zero_hours["input"]["profile"]["activities"][0]["hours_per_week"], 0)
        bad = [
            {"category": "not_a_category"}, {"hours_per_week": True},
            {"hours_per_week": -1}, {"hours_per_week": 169}, {"hours_per_week": float("nan")},
            {"hours_per_week": 10 ** 1000}, {"hours_per_week": "4"},
            {"weeks_per_year": 0}, {"weeks_per_year": 53}, {"weeks_per_year": 4.5},
            {"weeks_per_year": True}, {"organization": 42},
        ]
        for activity in bad:
            with self.subTest(activity=activity):
                with self.assertRaises(core.ValidationError):
                    core.prepare_assessment({"profile": {"activities": [activity]}})
        with self.assertRaises(core.ValidationError):
            core.prepare_assessment({"profile": {"activities": [{"name": "Activity"}] * 11}})


if __name__ == "__main__":
    unittest.main()
