from __future__ import annotations

import json
import os
import threading
import time
from dataclasses import dataclass
from typing import Any

from openai import OpenAI


DEFAULT_MODEL_NAME = "gpt-4o-mini"
DEFAULT_TIMEOUT_SECONDS = 20.0
DEFAULT_MAX_RETRIES = 1
MAX_RETRIES_CAP = 3


def _read_positive_float(name: str, default: float) -> float:
    try:
        value = float(os.getenv(name, ""))
    except ValueError:
        return default

    return value if value > 0 else default


def _read_retry_count(name: str, default: int) -> int:
    try:
        value = int(os.getenv(name, ""))
    except ValueError:
        return default

    if value < 0:
        return default

    # Retries multiply latency, so a typo must not turn one slow call into minutes.
    return min(value, MAX_RETRIES_CAP)


@dataclass(frozen=True)
class LlmUsage:
    model: str
    input_tokens: int
    output_tokens: int
    latency_ms: int


def _token_count(usage: Any, field: str) -> int:
    value = getattr(usage, field, 0) if usage is not None else 0
    return value if isinstance(value, int) and value >= 0 else 0


class OpenAiClientService:
    def __init__(self) -> None:
        self.model_name = os.getenv("OPENAI_MODEL_NAME", DEFAULT_MODEL_NAME)
        self._client: OpenAI | None = None
        self._lock = threading.Lock()

    def is_configured(self) -> bool:
        return bool(os.getenv("OPENAI_API_KEY", "").strip())

    def get_client(self) -> OpenAI:
        if self._client is not None:
            return self._client

        with self._lock:
            if self._client is not None:
                return self._client

            api_key = os.getenv("OPENAI_API_KEY", "").strip()

            if not api_key:
                raise RuntimeError("OPENAI_API_KEY is not configured")

            # Explicit bounds: the SDK default timeout is minutes, which would
            # hold a backend request far past its own timeout.
            self._client = OpenAI(
                api_key=api_key,
                timeout=_read_positive_float("OPENAI_TIMEOUT_SECONDS", DEFAULT_TIMEOUT_SECONDS),
                max_retries=_read_retry_count("OPENAI_MAX_RETRIES", DEFAULT_MAX_RETRIES),
            )

            return self._client

    def complete_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema_name: str,
        schema: dict[str, Any],
        temperature: float = 0.0,
    ) -> tuple[dict[str, Any], LlmUsage]:
        """Call the model with a strict JSON schema.

        Returns the parsed object and token usage. The schema constrains the
        shape, but callers still sanitize the result as a second line of defence.
        """
        client = self.get_client()

        started = time.perf_counter()
        response = client.chat.completions.create(
            model=self.model_name,
            temperature=temperature,
            response_format={
                "type": "json_schema",
                "json_schema": {
                    "name": schema_name,
                    "strict": True,
                    "schema": schema,
                },
            },
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        latency_ms = round((time.perf_counter() - started) * 1000)

        content = response.choices[0].message.content or "{}"
        usage = LlmUsage(
            model=self.model_name,
            input_tokens=_token_count(getattr(response, "usage", None), "prompt_tokens"),
            output_tokens=_token_count(getattr(response, "usage", None), "completion_tokens"),
            latency_ms=latency_ms,
        )

        return json.loads(content), usage


    def complete_step(
        self,
        *,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]],
        schema_name: str,
        schema: dict[str, Any],
        temperature: float = 0.0,
    ) -> tuple[Any, LlmUsage]:
        """One agent turn: the model either calls tools or answers with the strict schema.

        Returns the raw assistant message (with tool_calls or content) and usage.
        """
        client = self.get_client()

        started = time.perf_counter()
        response = client.chat.completions.create(
            model=self.model_name,
            temperature=temperature,
            messages=messages,
            tools=tools,
            response_format={
                "type": "json_schema",
                "json_schema": {"name": schema_name, "strict": True, "schema": schema},
            },
        )
        latency_ms = round((time.perf_counter() - started) * 1000)

        usage = LlmUsage(
            model=self.model_name,
            input_tokens=_token_count(getattr(response, "usage", None), "prompt_tokens"),
            output_tokens=_token_count(getattr(response, "usage", None), "completion_tokens"),
            latency_ms=latency_ms,
        )

        return response.choices[0].message, usage


openai_client_service = OpenAiClientService()
