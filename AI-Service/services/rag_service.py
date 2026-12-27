from __future__ import annotations

import os
import threading
from pathlib import Path
from typing import Any, Callable

from services.embedding_model_service import embedding_model_service


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_KNOWLEDGE_DIR = ROOT / "knowledge"
CHUNK_MAX_CHARS = 600

# Embeddings are (text, prefix) -> normalised vectors. Injected in tests.
Encoder = Callable[[list[str], str], list[list[float]]]


def _default_encoder(texts: list[str], prefix: str) -> list[list[float]]:
    embedding_model_service.ensure_loaded()

    vectors = embedding_model_service._model.encode(
        [f"{prefix}{text}" for text in texts],
        normalize_embeddings=True,
        convert_to_numpy=True,
        show_progress_bar=False,
    )

    return [[float(value) for value in vector] for vector in vectors]


def chunk_document(text: str, max_chars: int = CHUNK_MAX_CHARS) -> list[str]:
    """Group paragraphs into chunks of at most max_chars characters.

    A single paragraph longer than max_chars is kept whole rather than cut
    mid-sentence; the guides are short, so this is a safety net only.
    """
    paragraphs = [part.strip() for part in text.split("\n\n") if part.strip()]
    chunks: list[str] = []
    current = ""

    for paragraph in paragraphs:
        candidate = f"{current}\n\n{paragraph}" if current else paragraph

        if current and len(candidate) > max_chars:
            chunks.append(current)
            current = paragraph
        else:
            current = candidate

    if current:
        chunks.append(current)

    return chunks


def _title_of(text: str, fallback: str) -> str:
    for line in text.splitlines():
        if line.startswith("# "):
            return line[2:].strip()

    return fallback


def _dot(left: list[float], right: list[float]) -> float:
    return sum(a * b for a, b in zip(left, right))


class RagService:
    """In-memory guideline index. Only the knowledge base is ever indexed."""

    def __init__(
        self,
        *,
        knowledge_dir: Path | None = None,
        encode: Encoder | None = None,
        min_score: float | None = None,
    ) -> None:
        self.knowledge_dir = knowledge_dir or Path(
            os.getenv("RAG_KNOWLEDGE_DIR", str(DEFAULT_KNOWLEDGE_DIR))
        )
        self.encode = encode or _default_encoder
        self.min_score = (
            min_score
            if min_score is not None
            else float(os.getenv("RAG_MIN_SCORE", "0.80"))
        )
        self.enabled = os.getenv("RAG_ENABLED", "true").strip().lower() == "true"
        self._entries: list[dict[str, Any]] = []
        self._lock = threading.Lock()
        self._built = False

    def build_index(self) -> int:
        """Embed every guide once. Returns the number of chunks indexed."""
        with self._lock:
            entries: list[dict[str, Any]] = []
            files = sorted(self.knowledge_dir.glob("*.md"))
            texts: list[str] = []
            meta: list[tuple[str, str, str]] = []

            for path in files:
                content = path.read_text(encoding="utf-8")
                source = _title_of(content, path.stem)

                for index, chunk in enumerate(chunk_document(content)):
                    texts.append(chunk)
                    meta.append((f"{path.stem}-{index}", source, chunk))

            if texts:
                vectors = self.encode(texts, "passage: ")

                for (chunk_id, source, chunk), vector in zip(meta, vectors):
                    entries.append(
                        {
                            "id": chunk_id,
                            "source": source,
                            "text": chunk,
                            "vector": vector,
                        }
                    )

            self._entries = entries
            self._built = True

            return len(entries)

    def retrieve(self, query: str, top_k: int) -> list[dict[str, Any]]:
        if not self._built:
            self.build_index()

        if not self._entries:
            return []

        query_vector = self.encode([query], "query: ")[0]

        scored = [
            {
                "id": entry["id"],
                "source": entry["source"],
                "text": entry["text"],
                "score": round(_dot(query_vector, entry["vector"]), 4),
            }
            for entry in self._entries
        ]

        scored = [
            item for item in scored if item["score"] >= self.min_score
        ]
        scored.sort(key=lambda item: item["score"], reverse=True)

        return scored[:top_k]


rag_service = RagService()
