import json
from unittest.mock import patch

import pytest

import main
from services import complaint_classifier_service as classifier_module
from services.cache_service import cache_service
from services.complaint_classifier_service import complaint_classifier_service
from services.llm_meta import build_meta, estimate_cost_usd
from services.openai_client_service import LlmUsage
from services.openai_extraction_service import PROMPT_VERSION as EXTRACTION_VERSION

USAGE = LlmUsage(model="gpt-4o-mini", input_tokens=1000, output_tokens=500, latency_ms=420)
COMPLAINT = "Flood water in our lane, family of four on the roof, call 9876543210"

EXPECTED_KEYS = {
    "promptVersion",
    "model",
    "inputTokens",
    "outputTokens",
    "latencyMs",
    "costUsd",
    "fallbackReason",
}

LLM_RESULT = {
    "summary": "Family on roof",
    "category": "DISASTER_RELIEF",
    "severity": "CRITICAL",
    "location_hint": None,
    "required_people": 4,
    "required_skills": ["first_aid"],
    "needs_clarification": False,
    "clarification_questions": [],
    "processing_mode": "openai_llm",
}


@pytest.fixture(autouse=True)
def no_prices(monkeypatch):
    monkeypatch.delenv("OPENAI_INPUT_PRICE_PER_1M_USD", raising=False)
    monkeypatch.delenv("OPENAI_OUTPUT_PRICE_PER_1M_USD", raising=False)


def extract_body(client, auth_headers):
    response = client.post(
        "/internal/complaints/extract",
        json={"text": COMPLAINT, "location_hint": None},
        headers=auth_headers,
    )

    assert response.status_code == 200
    return response.json()


def test_cost_is_none_until_prices_are_configured():
    assert estimate_cost_usd(USAGE) is None


def test_cost_is_computed_from_env_prices_per_million_tokens(monkeypatch):
    monkeypatch.setenv("OPENAI_INPUT_PRICE_PER_1M_USD", "0.15")
    monkeypatch.setenv("OPENAI_OUTPUT_PRICE_PER_1M_USD", "0.60")

    # 1000 * 0.15 / 1e6 + 500 * 0.60 / 1e6 = 0.00015 + 0.0003
    assert estimate_cost_usd(USAGE) == pytest.approx(0.00045)


@pytest.mark.parametrize("value", ["cheap", "-1", ""])
def test_invalid_prices_leave_cost_unknown(monkeypatch, value):
    monkeypatch.setenv("OPENAI_INPUT_PRICE_PER_1M_USD", value)
    monkeypatch.setenv("OPENAI_OUTPUT_PRICE_PER_1M_USD", "0.60")

    assert estimate_cost_usd(USAGE) is None


def test_meta_has_the_contract_keys_and_no_text():
    meta = build_meta(prompt_version="v1", model="gpt-4o-mini", usage=USAGE)

    assert set(meta) == EXPECTED_KEYS
    assert meta["inputTokens"] == 1000
    assert meta["outputTokens"] == 500
    assert meta["latencyMs"] == 420


def test_extraction_response_carries_usage_metadata(client, auth_headers):
    with patch.object(main.openai_extraction_service, "extract", return_value=(LLM_RESULT, USAGE)):
        body = extract_body(client, auth_headers)

    assert body["meta"]["promptVersion"] == EXTRACTION_VERSION
    assert body["meta"]["inputTokens"] == 1000
    assert body["meta"]["fallbackReason"] is None


def test_extraction_fallback_reports_only_the_error_class(client, auth_headers):
    def boom(**_):
        raise RuntimeError("upstream said: " + COMPLAINT)

    with patch.object(main.openai_extraction_service, "extract", side_effect=boom):
        body = extract_body(client, auth_headers)

    assert body["data"]["processing_mode"] == "rule_based_mvp"
    assert body["meta"]["fallbackReason"] == "RuntimeError"
    assert body["meta"]["inputTokens"] is None
    assert body["meta"]["promptVersion"] == EXTRACTION_VERSION


def test_meta_never_contains_complaint_text(client, auth_headers):
    with patch.object(main.openai_extraction_service, "extract", return_value=(LLM_RESULT, USAGE)):
        body = extract_body(client, auth_headers)

    serialised = json.dumps(body["meta"])
    assert "9876543210" not in serialised
    assert "Flood" not in serialised
    assert set(body["meta"]) == EXPECTED_KEYS


@pytest.fixture
def no_redis_cache(monkeypatch):
    monkeypatch.setattr(cache_service, "get_json", lambda *_args, **_kwargs: None)
    monkeypatch.setattr(cache_service, "set_json", lambda *_args, **_kwargs: False)


def test_classifier_result_carries_usage_metadata(no_redis_cache):
    openai_result = {
        "modelName": "openai:gpt-4o-mini",
        "category": {"label": "DISASTER_RELIEF", "confidence": 0.9, "ranked": []},
        "severity": {"label": "HIGH", "confidence": 0.8, "ranked": []},
        "shadowMode": True,
    }

    with patch.object(
        complaint_classifier_service,
        "classify_with_openai",
        return_value=(openai_result, USAGE),
    ):
        result = complaint_classifier_service.classify(COMPLAINT)

    assert result["cacheHit"] is False
    assert result["meta"]["promptVersion"] == classifier_module.PROMPT_VERSION
    assert result["meta"]["model"] == "gpt-4o-mini"
    assert result["meta"]["fallbackReason"] is None


def test_classifier_fallback_records_the_reason_and_no_llm_prompt_version(no_redis_cache):
    local_result = {
        "modelName": "local-zero-shot",
        "category": {"label": "GENERAL_SUPPORT", "confidence": 0.4, "ranked": []},
        "severity": {"label": "MEDIUM", "confidence": 0.4, "ranked": []},
        "shadowMode": True,
    }

    with patch.object(
        complaint_classifier_service,
        "classify_with_openai",
        side_effect=TimeoutError("slow"),
    ), patch.object(
        complaint_classifier_service,
        "classify_with_local_model",
        return_value=local_result,
    ):
        result = complaint_classifier_service.classify(COMPLAINT)

    assert result["meta"]["fallbackReason"] == "TimeoutError"
    assert result["meta"]["promptVersion"] is None
    assert result["meta"]["inputTokens"] is None


def test_classifier_cache_hit_reports_zero_tokens(monkeypatch):
    cached = {
        "modelName": "openai:gpt-4o-mini",
        "category": {"label": "GENERAL_SUPPORT", "confidence": 0.5, "ranked": []},
        "severity": {"label": "MEDIUM", "confidence": 0.5, "ranked": []},
        "shadowMode": True,
    }
    monkeypatch.setattr(cache_service, "get_json", lambda *_args, **_kwargs: cached)

    result = complaint_classifier_service.classify(COMPLAINT)

    assert result["cacheHit"] is True
    assert result["meta"]["inputTokens"] == 0
    assert result["meta"]["outputTokens"] == 0
    assert result["meta"]["latencyMs"] == 0
