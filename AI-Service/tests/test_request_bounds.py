import pytest


@pytest.mark.parametrize(
    "path,body",
    [
        ("/internal/complaints/extract", {"text": "abcd"}),
        ("/internal/complaints/extract", {"text": "x" * 5001}),
        ("/internal/complaints/extract", {"text": "valid text here", "location_hint": "x" * 301}),
        ("/internal/complaints/priority", {"raw_text": "abc"}),
        ("/internal/complaints/priority", {"raw_text": "x" * 5001}),
        ("/internal/needs/summary", {"title": "x" * 301}),
        ("/internal/needs/summary", {"priority": "x" * 31}),
        ("/internal/ml/spam/predict", {"text": "ab"}),
        ("/internal/ml/spam/predict", {"text": "x" * 5001}),
        ("/internal/ml/embeddings/encode", {"text": "ab"}),
        ("/internal/ml/complaint-classifier/predict", {"text": "ab"}),
    ],
)
def test_out_of_range_input_is_rejected_before_any_model_runs(client, auth_headers, path, body):
    response = client.post(path, json=body, headers=auth_headers)

    assert response.status_code == 422


def test_missing_required_field_is_rejected(client, auth_headers):
    response = client.post("/internal/ml/spam/predict", json={}, headers=auth_headers)

    assert response.status_code == 422


def test_inputs_at_the_limits_are_accepted(client, auth_headers):
    response = client.post(
        "/internal/complaints/extract",
        json={"text": "x" * 5000, "location_hint": "y" * 300},
        headers=auth_headers,
    )

    assert response.status_code == 200
