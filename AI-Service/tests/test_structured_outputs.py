from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from services import complaint_classifier_service as classifier_module
from services import openai_extraction_service as extraction_module
from services.openai_client_service import LlmUsage, OpenAiClientService


def _response(content: str, prompt_tokens: int = 12, completion_tokens: int = 5):
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=content))],
        usage=SimpleNamespace(prompt_tokens=prompt_tokens, completion_tokens=completion_tokens),
    )


@pytest.fixture
def client_and_create(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    create = MagicMock(return_value=_response('{"ok": true}'))
    fake_client = MagicMock()
    fake_client.chat.completions.create = create

    with patch("services.openai_client_service.OpenAI", return_value=fake_client):
        service = OpenAiClientService()
        yield service, create


def test_complete_json_sends_a_strict_json_schema(client_and_create):
    service, create = client_and_create
    schema = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"], "additionalProperties": False}

    service.complete_json(system_prompt="s", user_prompt="u", schema_name="demo", schema=schema)

    response_format = create.call_args.kwargs["response_format"]
    assert response_format == {
        "type": "json_schema",
        "json_schema": {"name": "demo", "strict": True, "schema": schema},
    }


def test_complete_json_returns_parsed_data_and_usage(client_and_create):
    service, create = client_and_create
    create.return_value = _response('{"ok": true}', prompt_tokens=12, completion_tokens=5)

    data, usage = service.complete_json(system_prompt="s", user_prompt="u", schema_name="demo", schema={})

    assert data == {"ok": True}
    assert isinstance(usage, LlmUsage)
    assert usage.model == service.model_name
    assert usage.input_tokens == 12
    assert usage.output_tokens == 5
    assert usage.latency_ms >= 0


def test_missing_usage_is_reported_as_zero_tokens(client_and_create):
    service, create = client_and_create
    response = _response('{"ok": true}')
    response.usage = None
    create.return_value = response

    _, usage = service.complete_json(system_prompt="s", user_prompt="u", schema_name="demo", schema={})

    assert usage.input_tokens == 0
    assert usage.output_tokens == 0


def _assert_strict_compatible(schema, path="root"):
    """OpenAI strict mode: every object lists all its properties as required and forbids extras."""
    if not isinstance(schema, dict):
        return
    if schema.get("type") == "object":
        assert schema.get("additionalProperties") is False, f"{path} must set additionalProperties false"
        assert set(schema.get("required", [])) == set(schema.get("properties", {})), (
            f"{path} must require every property"
        )
    for key, value in schema.items():
        if isinstance(value, dict):
            _assert_strict_compatible(value, f"{path}.{key}")
        elif isinstance(value, list):
            for index, item in enumerate(value):
                _assert_strict_compatible(item, f"{path}.{key}[{index}]")
    for name, sub in schema.get("properties", {}).items():
        _assert_strict_compatible(sub, f"{path}.{name}")
    if isinstance(schema.get("items"), dict):
        _assert_strict_compatible(schema["items"], f"{path}.items")


def test_extraction_schema_is_strict_compatible():
    _assert_strict_compatible(extraction_module.EXTRACTION_SCHEMA)


def test_classification_schema_is_strict_compatible():
    _assert_strict_compatible(classifier_module._classification_schema())


def test_extraction_schema_enums_match_the_sanitizer_whitelists():
    props = extraction_module.EXTRACTION_SCHEMA["properties"]

    assert props["category"]["enum"] == extraction_module.VALID_CATEGORIES
    assert props["severity"]["enum"] == extraction_module.VALID_SEVERITIES
    assert props["required_skills"]["items"]["enum"] == extraction_module.VALID_SKILLS
