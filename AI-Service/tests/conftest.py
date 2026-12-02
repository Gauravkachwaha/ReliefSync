"""Shared fixtures for the AI-Service tests.

Real models are never loaded: the heavy ML libraries are replaced with stubs
before the application is imported, and each test patches the model
singletons it exercises. This keeps the suite fast and offline.
"""

from __future__ import annotations

import os
import sys
import types
from pathlib import Path
from unittest.mock import MagicMock

import pytest

ROOT = Path(__file__).resolve().parents[1]

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

SERVICE_KEY = "test-service-key"

# Set before the app is imported so module-level singletons read test values.
os.environ.update(
    {
        "AI_SERVICE_API_KEY": SERVICE_KEY,
        "REDIS_CACHE_ENABLED": "false",
        "OPENAI_API_KEY": "",
        "OPENAI_EXTRACTION_ENABLED": "true",
    }
)


class _StubModule(types.ModuleType):
    """A module whose every attribute is a MagicMock."""

    def __getattr__(self, name: str):
        if name.startswith("__"):
            raise AttributeError(name)

        value = MagicMock(name=f"{self.__name__}.{name}")
        setattr(self, name, value)

        return value


for heavy_module in ("torch", "transformers", "sentence_transformers"):
    sys.modules[heavy_module] = _StubModule(heavy_module)

from main import app  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture()
def auth_headers() -> dict[str, str]:
    return {"X-Service-Key": SERVICE_KEY}
