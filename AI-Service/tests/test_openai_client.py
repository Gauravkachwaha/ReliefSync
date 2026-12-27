from unittest.mock import MagicMock, patch

import pytest

from services.openai_client_service import OpenAiClientService


@pytest.fixture
def openai_env(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.delenv("OPENAI_TIMEOUT_SECONDS", raising=False)
    monkeypatch.delenv("OPENAI_MAX_RETRIES", raising=False)


def build_client():
    with patch("services.openai_client_service.OpenAI") as openai_cls:
        OpenAiClientService().get_client()

    return openai_cls


def test_client_has_a_bounded_timeout_and_retry_count_by_default(openai_env):
    openai_cls = build_client()

    openai_cls.assert_called_once_with(api_key="test-key", timeout=20.0, max_retries=1)


def test_timeout_and_retries_can_be_set_from_the_environment(openai_env, monkeypatch):
    monkeypatch.setenv("OPENAI_TIMEOUT_SECONDS", "5")
    monkeypatch.setenv("OPENAI_MAX_RETRIES", "0")

    openai_cls = build_client()

    openai_cls.assert_called_once_with(api_key="test-key", timeout=5.0, max_retries=0)


def test_invalid_environment_values_fall_back_to_defaults(openai_env, monkeypatch):
    monkeypatch.setenv("OPENAI_TIMEOUT_SECONDS", "soon")
    monkeypatch.setenv("OPENAI_MAX_RETRIES", "-3")

    openai_cls = build_client()

    openai_cls.assert_called_once_with(api_key="test-key", timeout=20.0, max_retries=1)


def test_retries_are_capped_so_a_typo_cannot_multiply_latency(openai_env, monkeypatch):
    monkeypatch.setenv("OPENAI_MAX_RETRIES", "50")

    openai_cls = build_client()

    _, kwargs = openai_cls.call_args
    assert kwargs["max_retries"] == 3


def test_client_is_created_once(openai_env):
    with patch("services.openai_client_service.OpenAI", return_value=MagicMock()) as openai_cls:
        service = OpenAiClientService()
        service.get_client()
        service.get_client()

    openai_cls.assert_called_once()
