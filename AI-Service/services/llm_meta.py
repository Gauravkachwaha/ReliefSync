from __future__ import annotations

import os
from typing import Any, Optional

from services.openai_client_service import LlmUsage


def _read_price(name: str) -> Optional[float]:
    raw = os.getenv(name, "").strip()

    if not raw:
        return None

    try:
        value = float(raw)
    except ValueError:
        return None

    return value if value >= 0 else None


def estimate_cost_usd(usage: LlmUsage) -> Optional[float]:
    """Cost from env-set prices per one million tokens; None when prices are unset."""
    input_price = _read_price("OPENAI_INPUT_PRICE_PER_1M_USD")
    output_price = _read_price("OPENAI_OUTPUT_PRICE_PER_1M_USD")

    if input_price is None or output_price is None:
        return None

    cost = (usage.input_tokens * input_price + usage.output_tokens * output_price) / 1_000_000

    return round(cost, 8)


def build_meta(
    *,
    prompt_version: Optional[str],
    model: str,
    usage: Optional[LlmUsage] = None,
    fallback_reason: Optional[str] = None,
) -> dict[str, Any]:
    """Usage metadata returned with every AI response. It never carries prompt or output text."""
    if usage is None:
        return {
            "promptVersion": prompt_version,
            "model": model,
            "inputTokens": None,
            "outputTokens": None,
            "latencyMs": None,
            "costUsd": None,
            "fallbackReason": fallback_reason,
        }

    return {
        "promptVersion": prompt_version,
        "model": usage.model,
        "inputTokens": usage.input_tokens,
        "outputTokens": usage.output_tokens,
        "latencyMs": usage.latency_ms,
        "costUsd": estimate_cost_usd(usage),
        "fallbackReason": fallback_reason,
    }


def fallback_reason_for(error: BaseException) -> str:
    # Only the exception class: messages can echo request content.
    return error.__class__.__name__
