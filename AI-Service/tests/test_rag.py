from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import app
from services.rag_service import RagService, chunk_document
SERVICE_KEY = "test-service-key"


FLOOD_VECTOR = [1.0, 0.0]
OTHER_VECTOR = [0.0, 1.0]
UNRELATED_VECTOR = [0.6, 0.6]


def fake_encode(texts: list[str], prefix: str) -> list[list[float]]:
    vectors = []

    for text in texts:
        lowered = text.lower()

        if "flood" in lowered and "unrelated" not in lowered:
            vectors.append(list(FLOOD_VECTOR))
        elif "unrelated" in lowered:
            vectors.append(list(UNRELATED_VECTOR))
        else:
            vectors.append(list(OTHER_VECTOR))

    return vectors


@pytest.fixture()
def knowledge_dir(tmp_path: Path) -> Path:
    (tmp_path / "flood.md").write_text(
        "# Flood guide\n\nFlood water is dangerous.\n\nFlood evacuation steps.\n\n"
        "Flood drinking water safety.",
        encoding="utf-8",
    )
    (tmp_path / "flood_shelter.md").write_text(
        "# Flood shelter\n\nFlood shelter capacity.",
        encoding="utf-8",
    )
    (tmp_path / "fire.md").write_text(
        "# Fire guide\n\nFire exits and smoke.",
        encoding="utf-8",
    )
    return tmp_path


@pytest.fixture()
def service(knowledge_dir: Path) -> RagService:
    return RagService(
        knowledge_dir=knowledge_dir,
        encode=fake_encode,
        min_score=0.8,
    )


@pytest.fixture()
def patched_route(monkeypatch, service):
    import routes.rag as rag_route

    monkeypatch.setattr(rag_route.rag_module, "rag_service", service)
    return service


def test_chunker_keeps_paragraphs_together_under_limit():
    text = "\n\n".join(["short paragraph"] * 3)
    chunks = chunk_document(text, max_chars=40)

    assert chunks == [
        "short paragraph\n\nshort paragraph",
        "short paragraph",
    ]


def test_index_embeds_every_guide_with_passage_prefix(knowledge_dir):
    calls = []

    def recording_encode(texts, prefix):
        calls.append(prefix)
        return fake_encode(texts, prefix)

    service = RagService(knowledge_dir=knowledge_dir, encode=recording_encode)

    count = service.build_index()

    assert count >= 2
    assert calls == ["passage: "]


def test_retrieve_returns_top_k_in_score_order(service):
    results = service.retrieve("flood", top_k=2)

    assert len(results) == 2
    assert all(item["source"].startswith("Flood") for item in results)
    assert results[0]["score"] >= results[1]["score"]
    assert set(results[0]) == {"id", "source", "text", "score"}


def test_retrieve_returns_nothing_below_similarity_floor(service):
    assert service.retrieve("unrelated question", top_k=4) == []


def test_retrieve_with_empty_knowledge_dir_returns_nothing(tmp_path):
    service = RagService(knowledge_dir=tmp_path, encode=fake_encode)

    assert service.retrieve("flood", top_k=4) == []


def test_route_requires_service_key(patched_route):
    client = TestClient(app)

    response = client.post(
        "/internal/rag/retrieve",
        json={"query": "flood water"},
    )

    assert response.status_code == 401


def test_route_rejects_bad_top_k(patched_route):
    client = TestClient(app)

    response = client.post(
        "/internal/rag/retrieve",
        json={"query": "flood water", "top_k": 50},
        headers={"X-Service-Key": SERVICE_KEY},
    )

    assert response.status_code == 422


def test_route_returns_chunks_with_ids_and_scores(patched_route):
    client = TestClient(app)

    response = client.post(
        "/internal/rag/retrieve",
        json={"query": "flood water", "top_k": 3},
        headers={"X-Service-Key": SERVICE_KEY},
    )

    assert response.status_code == 200
    chunks = response.json()["chunks"]
    assert chunks
    assert all(chunk["id"].startswith("flood-") for chunk in chunks)


def test_route_returns_empty_list_below_floor(patched_route):
    client = TestClient(app)

    response = client.post(
        "/internal/rag/retrieve",
        json={"query": "unrelated question"},
        headers={"X-Service-Key": SERVICE_KEY},
    )

    assert response.status_code == 200
    assert response.json() == {"chunks": []}


def test_route_is_503_when_disabled(patched_route):
    patched_route.enabled = False
    client = TestClient(app)

    response = client.post(
        "/internal/rag/retrieve",
        json={"query": "flood water"},
        headers={"X-Service-Key": SERVICE_KEY},
    )

    assert response.status_code == 503
