import pytest

from services.complaint_classifier_service import complaint_classifier_service
from services.embedding_model_service import embedding_model_service
from services.spam_model_service import spam_model_service

ROUTES = [
    ("/internal/ml/spam/predict", spam_model_service, "predict"),
    ("/internal/ml/embeddings/encode", embedding_model_service, "create_semantic_embedding"),
    ("/internal/ml/complaint-classifier/predict", complaint_classifier_service, "classify"),
]

BODY = {"text": "a flood has trapped several families"}


@pytest.mark.parametrize("path,service,method", ROUTES)
def test_returns_the_model_result(client, auth_headers, monkeypatch, path, service, method):
    monkeypatch.setattr(service, method, lambda *_args, **_kwargs: {"ok": True})

    response = client.post(path, json=BODY, headers=auth_headers)

    assert response.status_code == 200
    assert response.json() == {"ok": True}


@pytest.mark.parametrize("path,service,method", ROUTES)
def test_maps_input_errors_to_400(client, auth_headers, monkeypatch, path, service, method):
    def bad_input(*_args, **_kwargs):
        raise ValueError("Text must contain at least 3 non-space characters")

    monkeypatch.setattr(service, method, bad_input)

    response = client.post(path, json=BODY, headers=auth_headers)

    assert response.status_code == 400


@pytest.mark.parametrize("path,service,method", ROUTES)
def test_maps_model_failures_to_503_without_leaking_internals(
    client, auth_headers, monkeypatch, path, service, method
):
    def broken(*_args, **_kwargs):
        raise RuntimeError("CUDA out of memory at /srv/secret/path")

    monkeypatch.setattr(service, method, broken)

    response = client.post(path, json=BODY, headers=auth_headers)

    assert response.status_code == 503
    assert "secret" not in response.text


@pytest.mark.parametrize("path,service,method", ROUTES)
def test_a_disabled_model_answers_503_instead_of_crashing(
    client, auth_headers, monkeypatch, path, service, method
):
    monkeypatch.setattr(service, "enabled", False)

    response = client.post(path, json=BODY, headers=auth_headers)

    assert response.status_code == 503


@pytest.mark.parametrize(
    "path,service",
    [
        ("/internal/ml/spam/health", spam_model_service),
        ("/internal/ml/embeddings/health", embedding_model_service),
        ("/internal/ml/complaint-classifier/health", complaint_classifier_service),
    ],
)
def test_health_reports_unavailable_models_as_503(client, auth_headers, monkeypatch, path, service):
    monkeypatch.setattr(service, "enabled", False)

    response = client.get(path, headers=auth_headers)

    assert response.status_code == 503
