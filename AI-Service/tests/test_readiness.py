from fastapi.testclient import TestClient

from main import app
from services.complaint_classifier_service import complaint_classifier_service
from services.embedding_model_service import embedding_model_service
from services.spam_model_service import spam_model_service

client = TestClient(app)


def test_ready_without_a_service_key_and_with_lazy_models_not_loaded():
    response = client.get("/ready")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ready"
    assert set(body["models"]) == {"spam", "embedding", "classifier"}
    assert body["failedModels"] == []


def test_not_ready_when_an_enabled_model_failed_to_load(monkeypatch):
    monkeypatch.setattr(spam_model_service, "_load_error", "weights missing")

    response = client.get("/ready")

    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "not_ready"
    assert body["failedModels"] == ["spam"]
    assert body["models"]["spam"]["loadError"] == "weights missing"


def test_a_disabled_model_with_an_old_error_does_not_gate_readiness(monkeypatch):
    monkeypatch.setattr(embedding_model_service, "enabled", False)
    monkeypatch.setattr(embedding_model_service, "_load_error", "stale")

    assert client.get("/ready").status_code == 200


def test_readiness_never_triggers_a_model_load(monkeypatch):
    def boom():
        raise AssertionError("ensure_loaded must not run on /ready")

    for service in (spam_model_service, embedding_model_service, complaint_classifier_service):
        monkeypatch.setattr(service, "ensure_loaded", boom)

    assert client.get("/ready").status_code == 200
