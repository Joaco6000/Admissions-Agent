"""Small local HTTP interface for the admissions review workflow.

Run with ``python -m admissions_agent.server --port 8000``. Nothing is saved
from a request, and provider calls happen only through POST /api/evaluate.
"""

from __future__ import annotations

import argparse
import json
import os
import socket
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable
from urllib.parse import unquote, urlsplit

MAX_BODY_BYTES = 200_000
WEB_ROOT = Path(__file__).resolve().parent.parent / "web"
STATIC_FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
}


def _prepare(payload: dict[str, Any]) -> dict[str, Any]:
    from .core import prepare_assessment

    return prepare_assessment(payload)


def _evaluate(prepared: dict[str, Any]) -> dict[str, Any]:
    from .llm import evaluate_assessment

    return evaluate_assessment(prepared)


def _validate_review(prepared: dict[str, Any], review: dict[str, Any]) -> dict[str, Any]:
    from .llm import validate_assessment

    return validate_assessment(prepared, review)


def _configuration() -> dict[str, bool]:
    from .llm import is_ai_configured

    return {
        "ai_available": bool(is_ai_configured()),
        "model_configured": bool(os.environ.get("OPENAI_MODEL", "").strip()),
    }


def _unique_object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("The JSON contains duplicate fields.")
        result[key] = value
    return result


class AdmissionsHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(
        self,
        address: tuple[str, int],
        *,
        web_root: Path = WEB_ROOT,
        prepare_fn: Callable[[dict[str, Any]], dict[str, Any]] = _prepare,
        evaluate_fn: Callable[[dict[str, Any]], dict[str, Any]] = _evaluate,
        validate_fn: Callable[[dict[str, Any], dict[str, Any]], dict[str, Any]] = _validate_review,
        config_fn: Callable[[], dict[str, Any]] = _configuration,
    ) -> None:
        self.web_root = Path(web_root).resolve()
        self.prepare_fn = prepare_fn
        self.evaluate_fn = evaluate_fn
        self.validate_fn = validate_fn
        self.config_fn = config_fn
        super().__init__(address, AdmissionsHandler)
        self.allowed_hosts = {address[0].lower()}
        if address[0] in {"127.0.0.1", "localhost"}:
            self.allowed_hosts.update({"127.0.0.1", "localhost"})


class AdmissionsHandler(BaseHTTPRequestHandler):
    server: AdmissionsHTTPServer
    server_version = "AdmissionsAgent/1.0"
    sys_version = ""

    def setup(self) -> None:
        super().setup()
        self.connection.settimeout(15)

    def log_message(self, _format: str, *args: Any) -> None:
        # The application deliberately has no request or essay log.
        return

    def _headers(self, status: int, content_type: str, length: int) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self'; "
            "connect-src 'self'; img-src 'self' data:; object-src 'none'; "
            "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
        )
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

    def _json(self, status: int, value: Any) -> None:
        data = json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self._headers(status, "application/json; charset=utf-8", len(data))
        if self.command != "HEAD":
            self.wfile.write(data)

    def _error(self, status: int, message: str, details: list[str] | None = None) -> None:
        error: dict[str, Any] = {"message": message}
        if details:
            error["details"] = details
        self._json(status, {"error": error})

    def _host(self) -> tuple[str, int] | None:
        values = self.headers.get_all("Host", [])
        if len(values) != 1:
            return None
        try:
            host = urlsplit("//" + values[0])
            if host.username or host.password or host.path or host.query or host.fragment:
                return None
            name = (host.hostname or "").lower()
            port = host.port if host.port is not None else 80
            if name not in self.server.allowed_hosts or port != self.server.server_port:
                return None
            return name, port
        except ValueError:
            return None

    def _valid_host(self) -> bool:
        if self._host() is None:
            self._error(403, "The server only accepts its configured local address.")
            return False
        return True

    def _valid_origin(self) -> bool:
        origins = self.headers.get_all("Origin", [])
        if self.headers.get("Sec-Fetch-Site", "").lower() == "cross-site":
            self._error(403, "The request must originate from this local application.")
            return False
        if not origins:
            return True  # Permit local command-line clients with no browser Origin.
        if len(origins) != 1 or origins[0] == "null":
            self._error(403, "This request origin is not allowed.")
            return False
        try:
            origin = urlsplit(origins[0])
            origin_host = ((origin.hostname or "").lower(), origin.port if origin.port is not None else 80)
            valid = (
                origin.scheme == "http"
                and not origin.username
                and not origin.password
                and not origin.path
                and not origin.query
                and not origin.fragment
                and origin_host == self._host()
            )
        except ValueError:
            valid = False
        if not valid:
            self._error(403, "The request must originate from this local application.")
        return valid

    def _path(self) -> str:
        try:
            path = urlsplit(self.path)
            if path.scheme or path.netloc or path.fragment:
                return ""
            return unquote(path.path, errors="strict")
        except (ValueError, UnicodeError):
            return ""

    def _public_config(self) -> dict[str, bool]:
        values = self.server.config_fn()
        # Never serialize configuration wholesale: it may contain credentials.
        return {
            "ai_available": bool(values.get("ai_available", False)),
            "model_configured": bool(values.get("model_configured", False)),
        }

    def do_GET(self) -> None:
        if not self._valid_host():
            return
        path = self._path()
        if path == "/api/config":
            try:
                self._json(200, self._public_config())
            except Exception:
                self._error(500, "The local configuration could not be read.")
            return
        entry = STATIC_FILES.get(path)
        if entry is None:
            self._error(404, "Resource not found.")
            return
        filename, mime = entry
        location = self.server.web_root / filename
        # Reject even allowlisted files if a local symlink escapes the web root.
        if location.resolve().parent != self.server.web_root:
            self._error(404, "Resource not found.")
            return
        try:
            data = location.read_bytes()
        except OSError:
            self._error(404, "Resource not found.")
            return
        self._headers(200, mime, len(data))
        if self.command != "HEAD":
            self.wfile.write(data)

    def do_HEAD(self) -> None:
        self.do_GET()

    def do_OPTIONS(self) -> None:
        self._error(405, "Method not allowed.")

    def _body(self) -> dict[str, Any] | None:
        if self.headers.get("Transfer-Encoding"):
            self._error(400, "Transfer-Encoding is not supported.")
            return None
        lengths = self.headers.get_all("Content-Length", [])
        if not lengths:
            self._error(411, "The request must include Content-Length.")
            return None
        if len(lengths) != 1 or not lengths[0].isascii() or not lengths[0].isdigit():
            self._error(400, "Invalid Content-Length.")
            return None
        if len(lengths[0]) > 12:
            self._error(413, "The request exceeds the 200 KB limit.")
            return None
        length = int(lengths[0])
        if length > MAX_BODY_BYTES:
            self._error(413, "The request exceeds the 200 KB limit.")
            return None
        content_types = self.headers.get_all("Content-Type", [])
        if len(content_types) != 1 or content_types[0].split(";", 1)[0].strip().lower() != "application/json":
            self._error(415, "Use Content-Type: application/json.")
            return None
        try:
            raw = self.rfile.read(length)
            if len(raw) != length:
                self._error(400, "The request body is incomplete.")
                return None
            payload = json.loads(
                raw.decode("utf-8"),
                object_pairs_hook=_unique_object,
                parse_constant=lambda _value: (_ for _ in ()).throw(ValueError()),
            )
        except (UnicodeError, ValueError, RecursionError):
            self._error(400, "The request body must be a valid UTF-8 JSON object.")
            return None
        except (TimeoutError, socket.timeout):
            self._error(408, "The request timed out.")
            return None
        if not isinstance(payload, dict):
            self._error(400, "The request body must be a JSON object.")
            return None
        return payload

    def do_POST(self) -> None:
        if not self._valid_host() or not self._valid_origin():
            return
        path = self._path()
        if path not in {"/api/prepare", "/api/evaluate", "/api/validate-review"}:
            self._error(404, "Resource not found.")
            return
        payload = self._body()
        if payload is None:
            return
        review = None
        if path == "/api/validate-review":
            if (
                set(payload) != {"payload", "review"}
                or not isinstance(payload.get("payload"), dict)
                or not isinstance(payload.get("review"), dict)
            ):
                self._error(400, "The request must include payload and review as JSON objects.")
                return
            review = payload["review"]
            payload = payload["payload"]
        try:
            prepared = self.server.prepare_fn(payload)
        except ValueError as error:
            details = getattr(error, "errors", None)
            safe_details = [str(item) for item in details] if isinstance(details, list) else None
            self._error(400, "Check the information in the form.", safe_details)
            return
        except Exception:
            self._error(500, "Your review could not be prepared.")
            return
        if path == "/api/prepare":
            self._json(200, prepared)
            return
        if path == "/api/validate-review":
            try:
                result = self.server.validate_fn(prepared, review)
            except ValueError as error:
                message = str(error) if type(error).__name__ == "LLMEvaluationError" else "The chat review does not have the expected format."
                self._error(400, message)
                return
            except Exception:
                self._error(500, "The chat review could not be validated.")
                return
            self._json(200, result)
            return
        try:
            if not self._public_config()["ai_available"]:
                self._error(503, "AI review requires OPENAI_API_KEY and OPENAI_MODEL on the server. You can prepare your review and copy its prompt.")
                return
            result = self.server.evaluate_fn(prepared)
        except ValueError as error:
            # Only the adapter's intentionally public exception may supply a message.
            message = str(error) if type(error).__name__ == "LLMEvaluationError" else "The AI review could not be completed."
            self._error(502, message)
            return
        except Exception:
            self._error(502, "The AI review could not be completed. Try again or copy the prompt to use it in chat.")
            return
        self._json(200, result)


def create_server(host: str = "127.0.0.1", port: int = 8000, **kwargs: Any) -> AdmissionsHTTPServer:
    return AdmissionsHTTPServer((host, port), **kwargs)


def main() -> None:
    parser = argparse.ArgumentParser(description="Local university application essay and profile reviewer")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("The port must be between 0 and 65535.")
    server = create_server(port=args.port)
    print(f"Admissions Agent: http://127.0.0.1:{server.server_port}", flush=True)
    print("Press Ctrl+C to stop. Forms are not saved automatically.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
