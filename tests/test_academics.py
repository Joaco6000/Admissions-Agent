"""Academic calculations must preserve source grades and explicit assumptions."""

import copy
import json
import unittest
from decimal import Decimal

from admissions_agent import core
from admissions_agent.academics import parse_grade_number


class AcademicTests(unittest.TestCase):
    def prepare(self, grades):
        return core.prepare_assessment({"profile": {"grades": grades}})

    def test_argentine_average_is_preserved_without_linear_conversion(self):
        grades = {"value": "9,2", "scale": "De 1 a 10, se aprueba con 6", "system": "argentina_10"}
        before = copy.deepcopy(grades)
        result = self.prepare(grades)
        summary = result["academic_summary"]
        self.assertEqual(grades, before)
        self.assertEqual(result["input"]["profile"]["grades"], before)
        self.assertEqual(summary["status"], "not_converted")
        self.assertIsNone(summary["value"])
        self.assertNotIn("3.68", result["evaluation_prompt"])
        self.assertIn("class-rank-gpa", summary["source_url"])

    def test_no_system_is_inferred_from_an_average_or_a_written_scale(self):
        for grades in ({"value": 3.6, "scale": 4}, {"value": "A"}, {"value": "92", "scale": "US percent"}):
            with self.subTest(grades=grades):
                result = self.prepare(grades)
                self.assertEqual(result["academic_summary"]["status"], "not_converted")
                self.assertIsNone(result["academic_summary"]["value"])
        result = self.prepare({"value": "92", "scale": "0–100", "system": "percent_100"})
        self.assertIsNone(result["academic_summary"]["value"])

    def test_reported_gpa_accepts_decimal_comma_and_preserves_original(self):
        result = self.prepare({"value": "3,75", "scale": "0 a 4", "system": "gpa_4"})
        self.assertEqual(result["input"]["profile"]["grades"]["value"], "3,75")
        self.assertEqual(result["academic_summary"]["value"], 3.75)
        self.assertEqual(result["academic_summary"]["status"], "reported")
        self.assertEqual(result["academic_summary"]["method"], "user_reported_4_0")

    def test_explicit_numeric_scales_cannot_contradict_the_selected_system(self):
        for system, value, scale in (
            ("gpa_4", 4, 5), ("gpa_4", "3,75", "5,0"),
            ("argentina_10", 9, 100), ("percent_100", 90, "10"),
        ):
            with self.subTest(system=system, scale=scale):
                with self.assertRaises(core.ValidationError) as caught:
                    self.prepare({"system": system, "value": value, "scale": scale})
                self.assertTrue(any("choose another grading system" in error for error in caught.exception.errors))
        for scale in (4, 4.0, "4", "4,0", "De 0 a 4, sin bonificaciones"):
            with self.subTest(compatible_scale=scale):
                result = self.prepare({"system": "gpa_4", "value": 3.75, "scale": scale})
                self.assertEqual(result["academic_summary"]["value"], 3.75)
                self.assertEqual(result["input"]["profile"]["grades"]["scale"], scale)
        legacy = {"value": 4, "scale": 5}
        result = self.prepare(legacy)
        self.assertEqual(result["input"]["profile"]["grades"], legacy)
        self.assertEqual(result["academic_summary"]["status"], "not_converted")

    def test_missing_grades_never_become_zero(self):
        for grades in ({}, {"system": "gpa_4", "value": ""}, {"system": "us_letters", "courses": []},
                       {"system": "us_letters", "courses": [{"name": "", "grade": "", "credits": None}]}):
            with self.subTest(grades=grades):
                summary = self.prepare(grades)["academic_summary"]
                self.assertEqual(summary["status"], "missing")
                self.assertIsNone(summary["value"])
                self.assertIsNone(summary["total_credits"])
        self.assertEqual(self.prepare({"system": "gpa_4", "value": 0})["academic_summary"]["value"], 0)

    def test_course_gpa_uses_actual_credits_and_explicit_letter_table(self):
        grades = {"system": "us_letters", "courses": [
            {"name": "Math", "grade": "A", "credits": 3},
            {"name": "English", "grade": "B", "credits": 1},
            {"name": "Science", "grade": "F", "credits": 2},
        ]}
        summary = self.prepare(grades)["academic_summary"]
        self.assertEqual(summary["status"], "calculated")
        self.assertEqual(summary["value"], 2.5)
        self.assertEqual(summary["course_count"], 3)
        self.assertEqual(summary["total_credits"], 6.0)
        self.assertIn("adds no bonus points", summary["reason"])
        self.assertIn("get-started/how-to-calculate-gpa-4.0-scale", summary["source_url"])

    def test_incomplete_course_drafts_are_preserved_without_partial_gpa(self):
        grades = {"system": "us_letters", "courses": [
            {"name": "English", "grade": "A", "credits": None},
            {"name": "Math", "grade": "", "credits": None},
        ]}
        result = self.prepare(grades)
        self.assertEqual(result["input"]["profile"]["grades"]["courses"], grades["courses"])
        summary = result["academic_summary"]
        self.assertEqual(summary["status"], "missing")
        self.assertIsNone(summary["value"])
        self.assertIsNone(summary["total_credits"])
        self.assertEqual(summary["course_count"], 2)
        self.assertIn("1 course grade(s) are missing", summary["reason"])
        self.assertIn("a partial GPA is not calculated", summary["reason"])
        grades["courses"][1]["grade"] = "B"
        completed = self.prepare(grades)["academic_summary"]
        self.assertEqual(completed["status"], "calculated")
        self.assertEqual(completed["value"], 3.5)
        missing_key = self.prepare({"system": "us_letters", "courses": [{"credits": 2}]})
        self.assertEqual(missing_key["input"]["profile"]["grades"]["courses"], [{"name": "", "grade": "", "credits": 2}])
        self.assertIsNone(missing_key["academic_summary"]["value"])

    def test_omitted_credits_are_explicit_and_rounding_is_half_up(self):
        summary = self.prepare({"system": "us_letters", "courses": [
            {"name": "A", "grade": "A", "credits": .5},
            {"name": "D", "grade": "D", "credits": 3.5},
        ]})["academic_summary"]
        self.assertEqual(summary["value"], 1.38)
        equal = self.prepare({"system": "us_letters", "courses": [{"grade": "A"}, {"grade": "B"}]})["academic_summary"]
        self.assertEqual(equal["value"], 3.5)
        self.assertEqual(equal["total_credits"], 2)
        self.assertIn("all courses have equal weight", equal["reason"])
        mixed = self.prepare({"system": "us_letters", "courses": [{"grade": "A", "credits": 3}, {"grade": "F"}]})["academic_summary"]
        self.assertEqual(mixed["value"], 3)
        self.assertIn("1 course(s)", mixed["reason"])

    def test_invalid_scales_numbers_and_course_grades_are_rejected(self):
        invalid = [
            {"system": "invented", "value": 3.5},
            {"system": "gpa_4", "value": 4.1},
            {"system": "gpa_4", "value": True},
            {"system": "gpa_4", "value": "NaN"},
            {"system": "gpa_4", "value": "3,2.1"},
            {"system": "gpa_4", "value": float("inf")},
            {"system": "argentina_10", "value": -1},
            {"system": "argentina_10", "value": "10,1"},
            {"system": "percent_100", "value": "101"},
            {"system": "us_letters", "courses": "A"},
            {"system": "us_letters", "courses": [None]},
            {"system": "us_letters", "courses": [{"grade": "A+"}]},
            {"system": "us_letters", "courses": [{"grade": 4}]},
            {"system": "us_letters", "courses": [{"grade": "A", "credits": 0}]},
            {"system": "us_letters", "courses": [{"grade": "A", "credits": -1}]},
            {"system": "us_letters", "courses": [{"grade": "A", "credits": True}]},
            {"system": "us_letters", "courses": [{"grade": "A", "credits": float("nan")}]},
            {"system": "us_letters", "courses": [{"grade": "A", "credits": 10 ** 1000}]},
            {"system": "us_letters", "courses": [{"grade": "A", "credits": "1"}]},
            {"system": "original", "courses": [{"grade": "A"}]},
            {"system": "us_letters", "courses": [{"grade": "A"}] * 51},
        ]
        for grades in invalid:
            with self.subTest(grades=grades):
                with self.assertRaises(core.ValidationError):
                    self.prepare(grades)

    def test_academic_summary_is_available_to_the_profile_and_prompt(self):
        result = self.prepare({"system": "us_letters", "courses": [{"grade": "A"}]})
        self.assertEqual(result["academic_summary"], result["profile_summary"]["academic_summary"])
        prompt_data = json.loads(result["evaluation_prompt"].split("INPUT_JSON:\n", 1)[1])
        self.assertEqual(prompt_data["academic_summary"], result["academic_summary"])
        self.assertIsNone(result["personal_probability"]["range"])
        self.assertFalse(result["essay_meta"]["scoring_allowed"])

    def test_decimal_parser_rejects_expressions_and_non_finite_values(self):
        self.assertEqual(parse_grade_number(" 3,25 "), Decimal("3.25"))
        for value in ("3/4", "3e0", "__import__('os')", "Infinity", False):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    parse_grade_number(value)


if __name__ == "__main__":
    unittest.main()
