"""HTTP boundary tests: run without an API key, a browser, or a network service."""

from __future__ import annotations

import contextlib
import copy
import http.client
import io
import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from admissions_agent.core import prepare_assessment
from admissions_agent.server import MAX_BODY_BYTES, create_server


class ServerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.directory = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name)
        self.web = self.root / "web"
        self.web.mkdir()
        (self.web / "index.html").write_text("<!doctype html><title>Local review</title>", encoding="utf-8")
        (self.web / "app.js").write_text("'use strict';", encoding="utf-8")
        (self.web / "styles.css").write_text("body{color:black}", encoding="utf-8")
        (self.root / "private.txt").write_text("PRIVATE FILE MUST NOT BE SERVED", encoding="utf-8")
        self.prepared_payloads = []
        self.evaluated_payloads = []
        self.ai_enabled = False

        def prepare(payload: dict) -> dict:
            self.prepared_payloads.append(payload)
            return {
                "input": payload,
                "essay_meta": {"has_text": bool(payload.get("essay", {}).get("text"))},
                "personal_probability": {"status": "not_estimated", "range": None},
                "evaluation_prompt": "Prepared locally",
            }

        def evaluate(prepared: dict) -> dict:
            self.evaluated_payloads.append(prepared)
            return {**prepared, "evaluation_mode": "ai"}

        self.server = create_server(
            port=0,
            web_root=self.web,
            prepare_fn=prepare,
            evaluate_fn=evaluate,
            config_fn=lambda: {
                "ai_available": self.ai_enabled,
                "model_configured": self.ai_enabled,
                "api_key": "a-secret-that-must-never-escape",
            },
        )
        self.port = self.server.server_port
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.directory.cleanup()

    def request(self, method: str, path: str, body: bytes | None = None, headers: dict | None = None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            connection.request(method, path, body=body, headers=headers or {})
            response = connection.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            connection.close()

    def post(self, payload: dict, path: str = "/api/prepare", extra_headers: dict | None = None):
        headers = {"Content-Type": "application/json", **(extra_headers or {})}
        return self.request("POST", path, json.dumps(payload).encode("utf-8"), headers)

    def test_preparation_does_not_invoke_ai_and_preserves_missing_essay(self) -> None:
        status, headers, body = self.post({"profile": {"university": "MIT"}, "essay": {}})
        self.assertEqual(status, 200)
        data = json.loads(body)
        self.assertFalse(data["essay_meta"]["has_text"])
        self.assertEqual(data["personal_probability"]["status"], "not_estimated")
        self.assertEqual(len(self.prepared_payloads), 1)
        self.assertEqual(self.evaluated_payloads, [])
        self.assertEqual(headers["Cache-Control"], "no-store")

    def test_config_returns_only_boolean_flags_never_credentials(self) -> None:
        self.ai_enabled = True
        status, headers, body = self.request("GET", "/api/config")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"ai_available": True, "model_configured": True})
        self.assertNotIn(b"a-secret", body)
        self.assertNotIn(b"api_key", body)
        self.assertNotIn("Access-Control-Allow-Origin", headers)

    def test_cross_origin_requests_and_dns_rebinding_hosts_are_rejected(self) -> None:
        for origin in ("https://example.com", "null", f"http://127.0.0.1:{self.port + 1}"):
            with self.subTest(origin=origin):
                status, _, _ = self.post({}, extra_headers={"Origin": origin})
                self.assertEqual(status, 403)
        status, _, _ = self.post({}, extra_headers={"Host": f"attacker.example:{self.port}"})
        self.assertEqual(status, 403)
        status, _, _ = self.post({}, extra_headers={"Sec-Fetch-Site": "cross-site"})
        self.assertEqual(status, 403)
        self.assertEqual(self.prepared_payloads, [])

    def test_same_origin_browser_request_is_allowed(self) -> None:
        status, _, _ = self.post({}, extra_headers={"Origin": f"http://127.0.0.1:{self.port}"})
        self.assertEqual(status, 200)

    def test_body_limit_is_checked_before_preparation(self) -> None:
        oversized = b" " * (MAX_BODY_BYTES + 1)
        status, _, body = self.request("POST", "/api/prepare", oversized, {"Content-Type": "application/json"})
        self.assertEqual(status, 413)
        self.assertIn("200 KB", json.loads(body)["error"]["message"])
        self.assertEqual(self.prepared_payloads, [])

    def test_invalid_json_content_type_and_non_object_bodies_are_rejected(self) -> None:
        cases = [
            (b"{}", "text/plain", 415),
            (b"{broken", "application/json", 400),
            (b"[]", "application/json", 400),
            (b'{"score":NaN}', "application/json", 400),
            (b'{"profile":{},"profile":{}}', "application/json", 400),
            (b'\xff', "application/json", 400),
        ]
        for raw, content_type, expected in cases:
            with self.subTest(body=raw, content_type=content_type):
                status, _, _ = self.request("POST", "/api/prepare", raw, {"Content-Type": content_type})
                self.assertEqual(status, expected)
        self.assertEqual(self.prepared_payloads, [])

    def test_static_allowlist_blocks_traversal_and_private_files(self) -> None:
        for path in ("/../private.txt", "/%2e%2e/private.txt", "/%252e%252e/private.txt", "/private.txt", "/data/institution_facts.json", "/app.js/../../private.txt"):
            with self.subTest(path=path):
                status, _, body = self.request("GET", path)
                self.assertEqual(status, 404)
                self.assertNotIn(b"PRIVATE FILE", body)
        status, headers, body = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn(b"Local review", body)
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])

    def test_static_symlink_cannot_escape_web_directory(self) -> None:
        (self.web / "styles.css").unlink()
        (self.web / "styles.css").symlink_to(self.root / "private.txt")
        status, _, body = self.request("GET", "/styles.css")
        self.assertEqual(status, 404)
        self.assertNotIn(b"PRIVATE FILE", body)

    def test_evaluation_requires_config_and_explicit_endpoint(self) -> None:
        payload = {"profile": {"university": "MIT"}}
        status, _, _ = self.post(payload, "/api/evaluate")
        self.assertEqual(status, 503)
        self.assertEqual(self.evaluated_payloads, [])
        self.ai_enabled = True
        self.post(payload)
        self.assertEqual(self.evaluated_payloads, [])
        status, _, body = self.post(payload, "/api/evaluate")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["evaluation_mode"], "ai")
        self.assertEqual(len(self.evaluated_payloads), 1)
        self.assertEqual(self.evaluated_payloads[0]["input"], payload)

    def test_validation_errors_are_structured_and_unexpected_errors_are_redacted(self) -> None:
        class InputError(ValueError):
            errors = ["SAT fuera de rango."]

        def reject(_payload):
            raise InputError("input error")

        self.server.prepare_fn = reject
        status, _, body = self.post({})
        self.assertEqual(status, 400)
        self.assertEqual(json.loads(body)["error"]["details"], ["SAT fuera de rango."])

        def explode(_payload):
            raise RuntimeError("PRIVATE ESSAY AND API KEY")

        self.server.prepare_fn = explode
        status, _, body = self.post({})
        self.assertEqual(status, 500)
        self.assertNotIn(b"PRIVATE ESSAY", body)

    def test_requests_do_not_log_personal_text(self) -> None:
        output = io.StringIO()
        with contextlib.redirect_stderr(output):
            status, _, _ = self.post({"essay": {"text": "PERSONAL ESSAY SHOULD NOT BE LOGGED"}})
        self.assertEqual(status, 200)
        self.assertEqual(output.getvalue(), "")

    def chat_payload(self) -> tuple[dict, dict]:
        payload = {
            "profile": {"university": "MIT", "entry_type": "first_year", "applicant_group": "international"},
            "essay": {
                "text": "A small change taught me to listen.",
                "prompt": "Describe a meaningful learning experience.",
                "kind": "personal_statement",
                "max_words": 650,
            },
        }
        review = {
            "essay_evaluation": {
                "criteria": [
                    {"id": criterion, "level": 2, "quote": "A small change", "explanation": "La cita ofrece evidencia para una primera lectura."}
                    for criterion in ("prompt_fit", "reflection", "evidence", "structure", "clarity", "voice")
                ],
                "strengths": ["La frase presenta un aprendizaje."],
                "priorities": ["Desarrollar una escena concreta."],
                "questions": [],
                "summary": "El texto permite una lectura inicial de los criterios.",
            },
            "profile_evaluation": {
                "strengths": [],
                "development_areas": [],
                "missing_information": ["Faltan detalles sobre actividades."],
                "summary": "El perfil compartido es parcial.",
            },
        }
        return payload, review

    def test_chat_review_validates_locally_without_api_and_recalculates_score(self) -> None:
        from admissions_agent.llm import validate_assessment

        self.server.prepare_fn = prepare_assessment
        self.server.validate_fn = validate_assessment
        payload, review = self.chat_payload()
        with patch("admissions_agent.llm._request", side_effect=AssertionError("Network call forbidden")) as request:
            with patch("admissions_agent.llm._configuration", side_effect=AssertionError("API configuration forbidden")):
                status, _, body = self.post({"payload": payload, "review": review}, "/api/validate-review")
        self.assertEqual(status, 200, body)
        result = json.loads(body)
        self.assertEqual(result["evaluation_mode"], "chat")
        self.assertEqual(result["essay_evaluation"]["score_100"], 50)
        self.assertEqual(result["personal_probability"], prepare_assessment(payload)["personal_probability"])
        self.assertEqual(self.evaluated_payloads, [])
        request.assert_not_called()

    def test_chat_review_rejects_malformed_envelopes_and_probability_overrides(self) -> None:
        from admissions_agent.llm import validate_assessment

        self.server.prepare_fn = prepare_assessment
        self.server.validate_fn = validate_assessment
        payload, review = self.chat_payload()
        malformed = [
            {"payload": payload},
            {"payload": payload, "review": []},
            {"payload": payload, "review": {"essay_evaluation": {}}},
            {"payload": payload, "review": review, "other": True},
        ]
        forged = copy.deepcopy(review)
        forged["personal_probability"] = {"status": "estimated", "range": [90, 99]}
        malformed.append({"payload": payload, "review": forged})
        for body in malformed:
            with self.subTest(keys=list(body)):
                status, _, _ = self.post(body, "/api/validate-review")
                self.assertEqual(status, 400)
        self.assertEqual(self.evaluated_payloads, [])

    def test_academics_and_extracurriculars_survive_preparation_and_chat_validation(self) -> None:
        from admissions_agent.llm import validate_assessment

        self.server.prepare_fn = prepare_assessment
        self.server.validate_fn = validate_assessment
        payload, review = self.chat_payload()
        payload["profile"]["entry_year"] = 2028
        payload["profile"]["grades"] = {
            "system": "us_letters", "value": None, "scale": "A/B/C/D/F",
            "courses": [
                {"name": "Physics", "grade": "A", "credits": 3},
                {"name": "English", "grade": "B", "credits": 1},
            ],
        }
        activity = {
            "name": "Club de robótica", "category": "science_technology",
            "organization": "Escuela de ejemplo", "role": "Participante",
            "duration": "Un año", "contribution": "Documentación de un sensor",
            "hours_per_week": 4.5, "weeks_per_year": 30,
        }
        payload["profile"]["activities"] = [activity]
        status, _, body = self.post(payload, "/api/prepare")
        self.assertEqual(status, 200, body)
        prepared = json.loads(body)
        self.assertEqual(prepared["academic_summary"]["value"], 3.75)
        self.assertEqual(prepared["input"]["profile"]["activities"], [activity])
        status, _, body = self.post({"payload": prepared["input"], "review": review}, "/api/validate-review")
        self.assertEqual(status, 200, body)
        validated = json.loads(body)
        self.assertEqual(validated["academic_summary"], prepared["academic_summary"])
        self.assertEqual(validated["input"]["profile"]["entry_year"], 2028)
        self.assertEqual(validated["personal_probability"]["status"], "not_estimated")

    def test_chat_review_checks_quotes_against_current_essay(self) -> None:
        from admissions_agent.llm import validate_assessment

        self.server.prepare_fn = prepare_assessment
        self.server.validate_fn = validate_assessment
        payload, review = self.chat_payload()
        payload["essay"]["text"] = "A completely different essay is now in the form."
        status, _, _ = self.post({"payload": payload, "review": review}, "/api/validate-review")
        self.assertEqual(status, 400)
        self.assertEqual(self.evaluated_payloads, [])


if __name__ == "__main__":
    unittest.main()
