from unittest.mock import patch

import pytest

from services.complaint_classifier_service import complaint_classifier_service
from services.openai_extraction_service import openai_extraction_service
from services.pii_redaction import redact_pii
from services.openai_client_service import LlmUsage

FAKE_USAGE = LlmUsage(model="test", input_tokens=0, output_tokens=0, latency_ms=0)


@pytest.mark.parametrize(
    "raw, masked",
    [
        ("call me on 9876543210 please", "call me on [PHONE] please"),
        ("ring +91 98765 43210 now", "ring [PHONE] now"),
        ("reach +44 7700 900123 today", "reach [PHONE] today"),
        ("mail ravi.kumar+relief@example.com soon", "mail [EMAIL] soon"),
        ("aadhaar 1234 5678 9012 on file", "aadhaar [ID] on file"),
        ("PAN ABCDE1234F attached", "PAN [ID] attached"),
        ("account 00012345678 pending", "account [ID] pending"),
    ],
)
def test_direct_identifiers_are_masked(raw, masked):
    assert redact_pii(raw) == masked


def test_ordinary_numbers_and_words_are_left_alone():
    text = "Around 20 people need food near house 12 in sector 4, pin 226010"

    assert redact_pii(text) == text


def test_empty_and_none_input_are_safe():
    assert redact_pii("") == ""
    assert redact_pii(None) is None


def test_extraction_prompt_sent_to_openai_contains_no_phone_or_email():
    text = "Family stuck, call 9876543210 or write to ravi@example.com urgently"

    with patch(
        "services.openai_extraction_service.openai_client_service.complete_json",
        return_value=({"category": "GENERAL_SUPPORT", "severity": "MEDIUM"}, FAKE_USAGE),
    ) as complete:
        openai_extraction_service.extract(text, "Gomti Nagar")

    user_prompt = complete.call_args.kwargs["user_prompt"]
    assert "9876543210" not in user_prompt
    assert "ravi@example.com" not in user_prompt
    assert "[PHONE]" in user_prompt
    assert "[EMAIL]" in user_prompt


def test_classifier_prompt_sent_to_openai_contains_no_phone():
    raw = {
        "category": {"label": "GENERAL_SUPPORT", "confidence": 0.5, "ranked": []},
        "severity": {"label": "MEDIUM", "confidence": 0.5, "ranked": []},
    }

    with patch.object(complaint_classifier_service, "openai_enabled", True), patch(
        "services.complaint_classifier_service.openai_client_service.complete_json",
        return_value=(raw, FAKE_USAGE),
    ) as complete:
        complaint_classifier_service.classify_with_openai("Water leak, call 9123456789 today")

    user_prompt = complete.call_args.kwargs["user_prompt"]
    assert "9123456789" not in user_prompt
    assert "[PHONE]" in user_prompt
