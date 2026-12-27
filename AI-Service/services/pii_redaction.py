"""Mask direct personal identifiers before complaint text leaves for an LLM.

Patterns run from most to least specific: email, then phone numbers (so a
phone is not read as a long digit run), then Aadhaar- and PAN-like IDs, then
any other run of seven or more digits. Short numbers such as house numbers
and six-digit pin codes are left alone, because they help locate a need.
"""

from __future__ import annotations

import re
from typing import Optional

EMAIL_PATTERN = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")

# "+91 98765 43210", "+44 7700 900123" and similar international forms.
INTERNATIONAL_PHONE_PATTERN = re.compile(r"\+\d{1,3}[\s-]?\d{4,5}[\s-]?\d{4,6}")

# Indian mobile numbers: 10 digits starting 6-9, optionally with +91 or 0.
INDIAN_PHONE_PATTERN = re.compile(r"(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)")

# Aadhaar in its usual 4-4-4 grouping.
GROUPED_ID_PATTERN = re.compile(r"(?<!\d)\d{4}[\s-]\d{4}[\s-]\d{4}(?!\d)")

# PAN: five letters, four digits, one letter.
PAN_PATTERN = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")

LONG_NUMBER_PATTERN = re.compile(r"(?<!\d)\d{7,}(?!\d)")


def redact_pii(text: Optional[str]) -> Optional[str]:
    if not text:
        return text

    redacted = EMAIL_PATTERN.sub("[EMAIL]", text)
    redacted = INTERNATIONAL_PHONE_PATTERN.sub("[PHONE]", redacted)
    redacted = INDIAN_PHONE_PATTERN.sub("[PHONE]", redacted)
    redacted = GROUPED_ID_PATTERN.sub("[ID]", redacted)
    redacted = PAN_PATTERN.sub("[ID]", redacted)

    return LONG_NUMBER_PATTERN.sub("[ID]", redacted)
