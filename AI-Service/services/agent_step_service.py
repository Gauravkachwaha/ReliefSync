"""Stateless agent step: one model turn that either requests tool calls or returns a final proposal.

The loop lives in the backend. This service only builds the prompt, calls the model
once, and returns the result. It never reads a database and never executes a tool.
"""

from __future__ import annotations

import json
import os
from typing import Any

from services.agent_prompts import AGENT_SPECS
from services.llm_meta import build_meta
from services.openai_client_service import openai_client_service
from services.pii_redaction import redact_pii
from services.prompt_safety import wrap_untrusted


MAX_MESSAGE_CHARS = 4000


class AgentUnavailableError(Exception):
    """Agents are switched off, or no model key is configured."""


class AgentOutputError(Exception):
    """The model returned something that is not the agent's strict final schema."""


def agents_enabled() -> bool:
    return os.getenv("AGENTS_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}


def _to_model_message(message: dict[str, Any]) -> dict[str, Any]:
    if message["role"] == "tool":
        return {
            "role": "tool",
            "tool_call_id": message["tool_call_id"],
            "content": wrap_untrusted("untrusted", redact_pii(message["content"]) or ""),
        }

    if message["tool_calls"]:
        return {
            "role": "assistant",
            "content": None,
            "tool_calls": [
                {
                    "id": call["id"],
                    "type": "function",
                    "function": {"name": call["name"], "arguments": call["arguments"]},
                }
                for call in message["tool_calls"]
            ],
        }

    return {
        "role": message["role"],
        "content": wrap_untrusted("untrusted", redact_pii(message["content"]) or ""),
    }


def run_step(
    *,
    agent: str,
    messages: list[dict[str, str]],
    tools: list[dict[str, Any]],
) -> dict[str, Any]:
    if not agents_enabled() or not os.getenv("OPENAI_API_KEY", "").strip():
        raise AgentUnavailableError("Agents are unavailable")

    spec = AGENT_SPECS[agent]

    conversation = [{"role": "system", "content": spec.system_prompt}]
    for message in messages:
        conversation.append(_to_model_message(message))

    assistant, usage = openai_client_service.complete_step(
        messages=conversation,
        tools=tools,
        schema_name=spec.final_schema_name,
        schema=spec.final_schema,
    )
    meta = build_meta(prompt_version=spec.prompt_version, model=usage.model, usage=usage)

    tool_calls = getattr(assistant, "tool_calls", None) or []
    if tool_calls:
        return {
            "type": "tool_calls",
            "toolCalls": [
                {
                    "id": call.id,
                    "name": call.function.name,
                    "arguments": call.function.arguments,
                }
                for call in tool_calls
            ],
            "meta": meta,
        }

    try:
        final = json.loads(assistant.content or "")
    except (TypeError, ValueError) as error:
        raise AgentOutputError("Model output was not JSON") from error

    if not isinstance(final, dict):
        raise AgentOutputError("Model output was not an object")

    return {"type": "final", "final": final, "meta": meta}
