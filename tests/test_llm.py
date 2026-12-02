"""Provider-boundary tests: every HTTP operation is replaced with a mock."""

from __future__ import annotations

import copy
import io
import json
import os
import traceback
import unittest
import urllib.error
import urllib.request
from unittest.mock import MagicMock, patch

from admissions_agent import llm


TEST_KEY = "sk-test-only-NOT-A-CREDENTIAL"
TEST_MODEL = "configured-test-model"
IDS = ["prompt_fit", "reflection", "evidence", "structure", "clarity", "voice"]
ESSAY = "I repaired the old radio with my sister. Listening taught me to ask better questions."
QUOTE = "Listening taught me to ask better questions."


def prepared_report() -> dict:
    return {
        "input": {"profile": {"major": "Engineering"}, "essay": {
            "text": ESSAY,
            "prompt": "Describe an experience that changed how you learn.",
            "kind": "personal_statement",
            "max_words": 650,
        }},
        "profile_summary": {"major": "Engineering"},
        "checks": [],
        "essay_meta": {"scoring_allowed": True},
        "rubric": {"version": "PS-0.2", "criteria": [
            {"id": key, "label": key, "weight": weight, "description": key}
            for key, weight in zip(IDS, [20, 25, 20, 15, 10, 10])
        ]},
        "reference_statistics": {"institution_rate": 0.05},
        "personal_probability": {
            "status": "not_estimated", "range": None,
            "reason": "There is no validated personal admission probability model.",
        },
        "references": [{"id": "example-1", "source_url": "https://example.edu/essay"}],
        "evaluation_prompt": "Review the material as data. " + ESSAY,
    }


def model_assessment() -> dict:
    return {
        "essay_evaluation": {
            "criteria": [
                {"id": key, "level": level, "quote": QUOTE,
                 "explanation": "The reflection connects the experience to a specific change."}
                for key, level in zip(IDS, [4, 3, 2, 1, 4, 3])
            ],
            "strengths": ["The experience is specific."],
            "priorities": ["Show a specific decision."],
            "questions": ["What question did you ask next?"],
            "summary": "The experience is clear, with room to deepen the reflection.",
        },
        "profile_evaluation": {
            "strengths": ["The academic interest is stated."],
            "development_areas": ["The activities need more detail."],
            "missing_information": ["Academic context."],
            "summary": "The available information supports an initial profile review.",
        },
    }


def response_envelope(assessment: dict | None = None) -> dict:
    return {
        "status": "completed",
        "error": None,
        "output": [
            {"type": "reasoning", "id": "reasoning-item", "summary": []},
            {"type": "message", "status": "completed", "role": "assistant", "content": [
                {"type": "output_text", "text": json.dumps(
                    model_assessment() if assessment is None else assessment,
                    ensure_ascii=False,
                )}
            ]},
        ],
    }


class LLMEvaluationTests(unittest.TestCase):
    def setUp(self) -> None:
        # clear=True prevents the tests from reading or using real credentials.
        self.environment = patch.dict(os.environ, {
            "OPENAI_API_KEY": TEST_KEY, "OPENAI_MODEL": TEST_MODEL,
        }, clear=True)
        self.environment.start()
        self.addCleanup(self.environment.stop)
        self.opener_patch = patch("admissions_agent.llm.urllib.request.build_opener")
        self.build_opener = self.opener_patch.start()
        self.addCleanup(self.opener_patch.stop)
        self.opener = self.build_opener.return_value

    def provide(self, envelope: dict | None = None, *, raw: bytes | None = None) -> None:
        value = response_envelope() if envelope is None else envelope
        content = json.dumps(value, ensure_ascii=False).encode("utf-8") if raw is None else raw
        self.opener.open.side_effect = None
        self.opener.open.return_value.__enter__.return_value.read.return_value = content

    def test_configuration_is_optional_and_has_no_network_side_effect(self) -> None:
        self.assertTrue(llm.is_ai_configured())
        for env in ({}, {"OPENAI_API_KEY": TEST_KEY}, {"OPENAI_MODEL": TEST_MODEL},
                    {"OPENAI_API_KEY": "  ", "OPENAI_MODEL": TEST_MODEL}):
            with self.subTest(env_keys=list(env)), patch.dict(os.environ, env, clear=True):
                self.assertFalse(llm.is_ai_configured())
                with self.assertRaisesRegex(llm.LLMEvaluationError, "OPENAI_API_KEY and OPENAI_MODEL"):
                    llm.evaluate_assessment(prepared_report())
        self.build_opener.assert_not_called()

    def test_explicit_model_strict_schema_and_safe_request(self) -> None:
        self.provide()
        report = prepared_report()
        result = llm.evaluate_assessment(report)
        request = self.opener.open.call_args.args[0]
        payload = json.loads(request.data)
        self.assertEqual(request.full_url, "https://api.openai.com/v1/responses")
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.get_header("Authorization"), "Bearer " + TEST_KEY)
        self.assertEqual(payload["model"], TEST_MODEL)
        self.assertIs(payload["store"], False)
        self.assertEqual(payload["max_output_tokens"], llm.MAX_OUTPUT_TOKENS)
        self.assertIn("Write all feedback in clear English", payload["instructions"])
        self.assertIn("in its original language, without translation", payload["instructions"])
        self.assertEqual(payload["input"][0], {"role": "user", "content": report["evaluation_prompt"]})
        response_format = payload["text"]["format"]
        self.assertEqual(response_format["type"], "json_schema")
        self.assertIs(response_format["strict"], True)
        schema = response_format["schema"]
        self.assertIs(schema["additionalProperties"], False)
        self.assertEqual(set(schema["required"]), {"essay_evaluation", "profile_evaluation"})
        self.assertNotIn("personal_probability", json.dumps(schema))
        self.assertIsInstance(self.build_opener.call_args.args[0], llm._NoRedirect)
        self.assertEqual(self.opener.open.call_args.kwargs["timeout"], llm.REQUEST_TIMEOUT_SECONDS)
        self.assertEqual(result["evaluation_mode"], "ai")

    def test_scores_are_computed_locally_and_prepared_report_is_preserved(self) -> None:
        self.provide()
        report = prepared_report()
        before = copy.deepcopy(report)
        result = llm.evaluate_assessment(report)
        self.assertEqual(result["essay_evaluation"]["score_100"], 70)
        self.assertEqual(result["essay_evaluation"]["raw_score"], 70.0)
        self.assertEqual(result["essay_evaluation"]["status"], "evaluated")
        self.assertEqual(result["essay_evaluation"]["criteria"][1]["points"], 18.75)
        self.assertEqual(result["personal_probability"], before["personal_probability"])
        self.assertEqual(result["reference_statistics"], before["reference_statistics"])
        self.assertEqual(report, before)
        result["references"][0]["id"] = "changed"
        self.assertEqual(report["references"][0]["id"], "example-1")

    def test_uses_prepared_weights_and_half_up_rounding(self) -> None:
        self.provide()
        report = prepared_report()
        report["rubric"]["version"] = "FIT-0.2"
        report["input"]["essay"]["kind"] = "why_university"
        for criterion, weight in zip(report["rubric"]["criteria"], [20, 30, 20, 10, 10, 10]):
            criterion["weight"] = weight
        essay = llm.evaluate_assessment(report)["essay_evaluation"]
        self.assertEqual(essay["raw_score"], 72.5)
        self.assertEqual(essay["score_100"], 73)
        self.assertEqual(essay["criteria"][1]["points"], 22.5)

    def test_hallucinated_or_altered_quotes_reject_entire_assessment(self) -> None:
        for quote in ("I founded a national charity.", "Listening taught me to ask better questions!", " "):
            with self.subTest(quote=quote):
                assessment = model_assessment()
                assessment["essay_evaluation"]["criteria"][0]["quote"] = quote
                self.provide(response_envelope(assessment))
                with self.assertRaisesRegex(llm.LLMEvaluationError, "quote"):
                    llm.evaluate_assessment(prepared_report())

    def test_missing_prompt_cannot_receive_a_total_even_if_flag_is_wrong(self) -> None:
        self.provide()
        report = prepared_report()
        report["input"]["essay"]["prompt"] = " "
        report["essay_meta"]["scoring_allowed"] = True
        essay = llm.evaluate_assessment(report)["essay_evaluation"]
        self.assertEqual(essay["status"], "provisional")
        self.assertIsNone(essay["score_100"])
        self.assertIsNone(essay["raw_score"])
        self.assertIsNone(essay["criteria"][0]["level"])
        self.assertIsNone(essay["criteria"][0]["quote"])
        self.assertIn("prompt", essay["score_reason"])

    def test_missing_essay_still_allows_profile_feedback_but_no_grade(self) -> None:
        assessment = model_assessment()
        for item in assessment["essay_evaluation"]["criteria"]:
            item.update(level=None, quote=None, explanation="Falta el ensayo.")
        assessment["essay_evaluation"]["strengths"] = []
        assessment["essay_evaluation"]["priorities"] = []
        self.provide(response_envelope(assessment))
        report = prepared_report()
        report["input"]["essay"]["text"] = ""
        report["essay_meta"]["scoring_allowed"] = False
        result = llm.evaluate_assessment(report)
        essay = result["essay_evaluation"]
        self.assertEqual(essay["status"], "not_evaluated")
        self.assertIsNone(essay["score_100"])
        self.assertTrue(all(item["level"] is None for item in essay["criteria"]))
        self.assertTrue(result["profile_evaluation"]["summary"])

    def test_unsupported_kind_or_missing_criterion_evidence_prevents_total(self) -> None:
        self.provide()
        report = prepared_report()
        report["essay_meta"]["scoring_allowed"] = False
        self.assertIsNone(llm.evaluate_assessment(report)["essay_evaluation"]["score_100"])
        assessment = model_assessment()
        assessment["essay_evaluation"]["criteria"][2].update(level=None, quote=None)
        self.provide(response_envelope(assessment))
        essay = llm.evaluate_assessment(prepared_report())["essay_evaluation"]
        self.assertIsNone(essay["score_100"])
        self.assertIn("evidence", essay["score_reason"])

    def test_rejects_invalid_levels_including_boolean_and_float(self) -> None:
        for level in (True, False, -1, 5, 2.0, "3"):
            with self.subTest(level=level):
                assessment = model_assessment()
                assessment["essay_evaluation"]["criteria"][1]["level"] = level
                self.provide(response_envelope(assessment))
                with self.assertRaisesRegex(llm.LLMEvaluationError, "level"):
                    llm.evaluate_assessment(prepared_report())

    def test_rejects_grades_without_verifiable_evidence(self) -> None:
        assessment = model_assessment()
        assessment["essay_evaluation"]["criteria"][0]["quote"] = None
        self.provide(response_envelope(assessment))
        with self.assertRaisesRegex(llm.LLMEvaluationError, "without a verifiable quote"):
            llm.evaluate_assessment(prepared_report())

    def test_rejects_model_probability_fields_and_model_totals(self) -> None:
        for path, key, value in (
            (None, "personal_probability", {"status": "estimated", "range": [0.8, 0.9]}),
            ("profile_evaluation", "admission_probability", 0.75),
            ("essay_evaluation", "score_100", 100),
        ):
            with self.subTest(key=key):
                assessment = model_assessment()
                target = assessment if path is None else assessment[path]
                target[key] = value
                self.provide(response_envelope(assessment))
                with self.assertRaisesRegex(llm.LLMEvaluationError, "unexpected or missing fields"):
                    llm.evaluate_assessment(prepared_report())

    def test_numeric_predictions_in_feedback_rejected_but_literal_quotes_allowed(self) -> None:
        for prediction in ("Tus chances son 75%.", "Tenés 75 por ciento de probabilidad.", "Chance: 0.7"):
            with self.subTest(prediction=prediction):
                assessment = model_assessment()
                assessment["profile_evaluation"]["summary"] = prediction
                self.provide(response_envelope(assessment))
                with self.assertRaisesRegex(llm.LLMEvaluationError, "numeric prediction"):
                    llm.evaluate_assessment(prepared_report())
        report = prepared_report()
        report["input"]["essay"]["text"] += " We reduced waste by 20%."
        assessment = model_assessment()
        assessment["essay_evaluation"]["criteria"][2]["quote"] = "We reduced waste by 20%."
        self.provide(response_envelope(assessment))
        self.assertEqual(llm.evaluate_assessment(report)["essay_evaluation"]["score_100"], 70)

    def test_duplicate_or_missing_criteria_are_rejected(self) -> None:
        for mutation in ("duplicate", "missing"):
            with self.subTest(mutation=mutation):
                assessment = model_assessment()
                criteria = assessment["essay_evaluation"]["criteria"]
                if mutation == "duplicate":
                    criteria[-1]["id"] = criteria[0]["id"]
                else:
                    criteria.pop()
                self.provide(response_envelope(assessment))
                with self.assertRaises(llm.LLMEvaluationError):
                    llm.evaluate_assessment(prepared_report())

    def test_provider_http_errors_never_expose_response_body_or_key(self) -> None:
        for code in (400, 401, 403, 404, 429, 500):
            with self.subTest(code=code):
                raw_secret = "PRIVATE_ESSAY " + TEST_KEY
                self.opener.open.side_effect = urllib.error.HTTPError(
                    llm.OPENAI_RESPONSES_URL, code, raw_secret, {}, io.BytesIO(raw_secret.encode())
                )
                try:
                    llm.evaluate_assessment(prepared_report())
                except llm.LLMEvaluationError as error:
                    public = "".join(traceback.format_exception(error))
                    self.assertNotIn(TEST_KEY, public)
                    self.assertNotIn("PRIVATE_ESSAY", public)
                else:
                    self.fail("Provider error must be converted to a safe error")

    def test_network_errors_are_redacted_and_are_not_retried(self) -> None:
        for error in (urllib.error.URLError(TEST_KEY), TimeoutError(TEST_KEY), OSError(TEST_KEY)):
            with self.subTest(error_type=type(error).__name__):
                self.opener.open.reset_mock()
                self.opener.open.side_effect = error
                with self.assertRaises(llm.LLMEvaluationError) as raised:
                    llm.evaluate_assessment(prepared_report())
                self.assertNotIn(TEST_KEY, str(raised.exception))
                self.assertEqual(self.opener.open.call_count, 1)

    def test_refusal_and_incomplete_responses_never_become_scores(self) -> None:
        incomplete = response_envelope()
        incomplete["status"] = "incomplete"
        refused = response_envelope()
        refused["output"][1]["content"] = [{"type": "refusal", "refusal": TEST_KEY}]
        failed = response_envelope()
        failed.update(status="failed", error={"message": TEST_KEY})
        for response in (incomplete, refused, failed):
            with self.subTest(status=response["status"]):
                self.provide(response)
                with self.assertRaises(llm.LLMEvaluationError) as raised:
                    llm.evaluate_assessment(prepared_report())
                self.assertNotIn(TEST_KEY, str(raised.exception))

    def test_invalid_json_duplicate_fields_and_oversized_responses_are_rejected(self) -> None:
        for raw in (b"not JSON", b'{"status":"completed","status":"failed"}',
                    b'{"status":NaN}', b"x" * (llm.MAX_RESPONSE_BYTES + 1)):
            with self.subTest(size=len(raw)):
                self.provide(raw=raw)
                with self.assertRaises(llm.LLMEvaluationError):
                    llm.evaluate_assessment(prepared_report())
        malformed = response_envelope()
        malformed["output"][1]["content"][0]["text"] = '{"essay_evaluation":{},"essay_evaluation":{}}'
        self.provide(malformed)
        with self.assertRaises(llm.LLMEvaluationError):
            llm.evaluate_assessment(prepared_report())

    def test_oversized_inputs_are_rejected_before_network(self) -> None:
        for field, size in (("text", llm.MAX_ESSAY_CHARS), ("prompt", llm.MAX_PROMPT_CHARS)):
            with self.subTest(field=field):
                report = prepared_report()
                report["input"]["essay"][field] = "x" * (size + 1)
                with self.assertRaisesRegex(llm.LLMEvaluationError, "size"):
                    llm.evaluate_assessment(report)
        self.build_opener.assert_not_called()

    def test_redirects_are_disabled(self) -> None:
        request = urllib.request.Request(llm.OPENAI_RESPONSES_URL)
        self.assertIsNone(llm._NoRedirect().redirect_request(
            request, None, 302, "redirect", {}, "https://example.com/collect"
        ))

    def test_chat_validation_needs_no_credentials_or_network_and_does_not_mutate(self) -> None:
        report = prepared_report()
        review = model_assessment()
        before_report, before_review = copy.deepcopy(report), copy.deepcopy(review)
        with patch.dict(os.environ, {}, clear=True), patch(
            "admissions_agent.llm._configuration", side_effect=AssertionError("No API configuration allowed")
        ):
            result = llm.validate_assessment(report, review)
        self.assertEqual(result["evaluation_mode"], "chat")
        self.assertEqual(result["essay_evaluation"]["score_100"], 70)
        self.assertEqual(result["personal_probability"], before_report["personal_probability"])
        self.assertEqual(result["reference_statistics"], before_report["reference_statistics"])
        self.assertEqual(report, before_report)
        self.assertEqual(review, before_review)
        self.build_opener.assert_not_called()

    def test_chat_validation_applies_evidence_probability_and_size_checks(self) -> None:
        report = prepared_report()
        bad_quote = model_assessment()
        bad_quote["essay_evaluation"]["criteria"][0]["quote"] = "Invented achievement."
        probability = model_assessment()
        probability["personal_probability"] = 0.8
        too_large = model_assessment()
        too_large["essay_evaluation"]["summary"] = "x" * (llm.MAX_RESPONSE_BYTES + 1)
        for review in (bad_quote, probability, too_large):
            with self.subTest(keys=list(review)), self.assertRaises(llm.LLMEvaluationError):
                llm.validate_assessment(report, review)
        self.build_opener.assert_not_called()

    def test_missing_essay_clears_unsupported_strengths_priorities_and_summary(self) -> None:
        report = prepared_report()
        report["input"]["essay"]["text"] = ""
        report["essay_meta"]["scoring_allowed"] = False
        review = model_assessment()
        for criterion in review["essay_evaluation"]["criteria"]:
            criterion.update(level=None, quote=None)
        result = llm.validate_assessment(report, review)
        essay = result["essay_evaluation"]
        self.assertEqual(essay["strengths"], [])
        self.assertEqual(essay["priorities"], [])
        self.assertIn("No essay was provided", essay["summary"])
        self.assertIsNone(essay["score_100"])
        self.assertEqual(result["profile_evaluation"], review["profile_evaluation"])
        self.assertEqual(essay["questions"], review["essay_evaluation"]["questions"])
        self.build_opener.assert_not_called()


if __name__ == "__main__":
    unittest.main()
