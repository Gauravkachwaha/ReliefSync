import pytest

# Every internal endpoint, as (method, path, json body).
INTERNAL_ENDPOINTS = [
    ("get", "/internal/ping", None),
    ("post", "/internal/complaints/extract", {"text": "A flood has trapped families"}),
    ("post", "/internal/complaints/priority", {"raw_text": "A flood has trapped families"}),
    ("post", "/internal/needs/summary", {"title": "Boats"}),
    ("get", "/internal/ml/spam/health", None),
    ("post", "/internal/ml/spam/predict", {"text": "win free money now"}),
    ("get", "/internal/ml/embeddings/health", None),
    ("post", "/internal/ml/embeddings/encode", {"text": "flood in the old city"}),
    ("get", "/internal/ml/complaint-classifier/health", None),
    ("post", "/internal/ml/complaint-classifier/predict", {"text": "flood in the old city"}),
    ("get", "/internal/cache/health", None),
    ("post", "/internal/agent/step", {"agent": "escalation_triage", "messages": [{"role": "user", "content": "Case 1"}]}),
]


def call(client, method, path, body, headers=None):
    return getattr(client, method)(path, json=body, headers=headers or {}) if body else getattr(
        client, method
    )(path, headers=headers or {})


@pytest.mark.parametrize("method,path,body", INTERNAL_ENDPOINTS)
def test_rejects_missing_service_key(client, method, path, body):
    assert call(client, method, path, body).status_code == 401


@pytest.mark.parametrize("method,path,body", INTERNAL_ENDPOINTS)
def test_rejects_wrong_service_key(client, method, path, body):
    response = call(client, method, path, body, {"X-Service-Key": "wrong-key"})

    assert response.status_code == 401


def test_accepts_the_correct_key(client, auth_headers):
    response = client.get("/internal/ping", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["success"] is True


def test_refuses_all_requests_when_no_key_is_configured(client, monkeypatch):
    monkeypatch.delenv("AI_SERVICE_API_KEY")

    response = client.get("/internal/ping", headers={"X-Service-Key": "anything"})

    assert response.status_code == 500


def test_public_health_needs_no_key(client):
    assert client.get("/health").status_code == 200
