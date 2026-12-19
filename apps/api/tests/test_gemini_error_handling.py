"""Unit tests for hardened Gemini API client error taxonomy, retries, streaming,
tool-call validation, and embedding safeguards (fully mocked — CI-safe)."""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-gemini-test-{os.getpid()}.db"
os.environ.setdefault("APP_ENV", "development")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ.setdefault("JWT_SECRET", "test-secret-for-mastry-platform-32-chars-minimum")

import httpx  # noqa: E402
import pytest  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.integrations import gemini  # noqa: E402


def _mock_resp(status_code: int, payload: dict | None = None, text: str = "") -> MagicMock:
    r = MagicMock(spec=httpx.Response)
    r.status_code = status_code
    r.text = text or (json.dumps(payload) if payload is not None else "")
    r.json.return_value = payload if payload is not None else {}
    return r


def test_classify_gemini_error_taxonomy():
    assert gemini.classify_gemini_error(401, "API_KEY_INVALID") == ("auth", False, False)
    assert gemini.classify_gemini_error(403, "PERMISSION_DENIED") == ("permission", False, False)
    assert gemini.classify_gemini_error(400, "invalid argument") == ("invalid_request", False, False)
    assert gemini.classify_gemini_error(404, "model not found") == ("model_unavailable", False, True)
    assert gemini.classify_gemini_error(429, "Quota exceeded for quota metric RequestsPerDay") == ("quota", False, False)
    assert gemini.classify_gemini_error(429, "Quota exceeded for quota metric GenerateRequestsPerMinutePerProjectPerModel") == ("rate_limit", True, True)
    assert gemini.classify_gemini_error(429, "Too many requests") == ("rate_limit", True, True)
    assert gemini.classify_gemini_error(503, "Service unavailable") == ("server_error", True, True)


def test_valid_generate_returns_metadata():
    ok = _mock_resp(200, {
        "candidates": [{"content": {"parts": [{"text": "Hello MAstry"}]}, "finishReason": "STOP"}],
        "usageMetadata": {"promptTokenCount": 12, "candidatesTokenCount": 4},
    })
    with patch.object(settings, "gemini_api_key", "fake-key"), \
         patch.object(gemini.httpx, "post", return_value=ok) as mock_post:
        res = gemini.gemini_generate("sys", "hi")
    assert res.text == "Hello MAstry"
    assert res.prompt_tokens == 12
    assert res.completion_tokens == 4
    assert res.finish_reason == "STOP"
    assert res.truncated is False
    assert res.error_category is None
    assert mock_post.call_count == 1


@pytest.mark.parametrize("status,body,expected_cat", [
    (401, '{"error":{"status":"UNAUTHENTICATED","message":"Invalid key"}}', "auth"),
    (403, '{"error":{"status":"PERMISSION_DENIED","message":"Forbidden"}}', "permission"),
    (400, '{"error":{"status":"INVALID_ARGUMENT","message":"Bad payload"}}', "invalid_request"),
    (429, '{"error":{"status":"RESOURCE_EXHAUSTED","message":"Quota exceeded"}}', "quota"),
])
def test_non_retryable_errors_stop_immediately_without_fallback_loop(status, body, expected_cat):
    with patch.object(settings, "gemini_api_key", "fake-key"), \
         patch.object(gemini.httpx, "post", return_value=_mock_resp(status, text=body)) as mock_post:
        res = gemini.gemini_generate("sys", "hi")
    assert res.text == ""
    assert res.error_category == expected_cat
    assert mock_post.call_count == 1


def test_404_falls_back_and_503_recovers_with_bounded_retry():
    r_404 = _mock_resp(404, text="model not found")
    r_503 = _mock_resp(503, text="unavailable")
    r_ok = _mock_resp(200, {
        "candidates": [{"content": {"parts": [{"text": "Recovered"}]}, "finishReason": "STOP"}],
        "usageMetadata": {"promptTokenCount": 5, "candidatesTokenCount": 2},
    })
    with patch.object(settings, "gemini_api_key", "fake-key"), \
         patch.object(gemini, "_backoff_sleep", return_value=None), \
         patch.object(gemini.httpx, "post", side_effect=[r_404, r_503, r_ok]) as mock_post:
        res = gemini.gemini_generate("sys", "hi")
    assert res.text == "Recovered"
    assert mock_post.call_count == 3


def test_blocked_and_empty_responses():
    blocked = _mock_resp(200, {"promptFeedback": {"blockReason": "SAFETY"}, "candidates": []})
    with patch.object(settings, "gemini_api_key", "fake-key"), \
         patch.object(gemini.httpx, "post", return_value=blocked) as mock_post:
        res = gemini.gemini_generate("sys", "bad")
    assert res.text == ""
    assert res.error_category == "blocked"
    assert mock_post.call_count == 1

    empty = _mock_resp(200, {"candidates": [{"content": {"parts": []}, "finishReason": "STOP"}]})
    with patch.object(settings, "gemini_api_key", "fake-key"), \
         patch.object(gemini.httpx, "post", return_value=empty):
        res2 = gemini.gemini_generate("sys", "hi")
    assert res2.text == ""
    assert res2.error_category == "empty"


def test_incomplete_stream_detected():
    lines = [
        'data: {"candidates":[{"content":{"parts":[{"text":"Partial answer"}]}}]}',
    ]
    stream_cm = MagicMock()
    stream_resp = MagicMock()
    stream_resp.status_code = 200
    stream_resp.iter_lines.return_value = iter(lines)
    stream_cm.__enter__.return_value = stream_resp
    stream_cm.__exit__.return_value = False

    meta: dict = {}
    with patch.object(settings, "gemini_api_key", "fake-key"), \
         patch.object(gemini.httpx, "stream", return_value=stream_cm):
        out = list(gemini.gemini_generate_stream("sys", "hi", meta_out=meta))
    assert "".join(d for d, _ in out) == "Partial answer"
    assert meta["complete"] is False
    assert meta["truncated"] is True


def test_function_calling_filters_unknown_and_malformed_calls():
    payload = {
        "candidates": [{
            "content": {
                "parts": [
                    {"functionCall": {"name": "search_jobs", "args": {"query": "python"}}},
                    {"functionCall": {"name": "exec_shell", "args": {"cmd": "rm -rf /"}}},
                    {"functionCall": {"name": "search_jobs", "args": "not-a-dict"}},
                ]
            }
        }]
    }
    decls = [{"name": "search_jobs", "description": "search"}]
    with patch.object(settings, "gemini_api_key", "fake-key"), \
         patch.object(gemini.httpx, "post", return_value=_mock_resp(200, payload)):
        calls, _ = gemini.gemini_request_tool_calls("sys", "hi", function_declarations=decls)
    assert calls == [{"name": "search_jobs", "args": {"query": "python"}}]


def test_embedding_stops_on_auth_error():
    with patch.object(settings, "gemini_api_key", "bad-key"), \
         patch.object(gemini.httpx, "post", return_value=_mock_resp(401, text="API_KEY_INVALID")) as mock_post:
        with pytest.raises(gemini.GeminiProviderError) as exc_info:
            gemini.gemini_embed(["hello", "world"])
    assert exc_info.value.category == "auth"
    assert mock_post.call_count == 1
