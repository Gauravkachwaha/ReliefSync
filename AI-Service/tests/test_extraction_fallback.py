import main
from services.openai_client_service import LlmUsage

USAGE = LlmUsage(model="gpt-4o-mini", input_tokens=120, output_tokens=40, latency_ms=350)

BODY = {
    "text": "Heavy flood, around 20 people are trapped on the roof near Gomti Nagar bridge",
    "location_hint": "Gomti Nagar",
}

LLM_RESULT = {
    "summary": "Flood victims trapped",
    "category": "DISASTER_RELIEF",
    "severity": "CRITICAL",
    "location_hint": "Gomti Nagar",
    "required_people": 20,
    "required_skills": ["rescue"],
    "needs_clarification": False,
    "clarification_questions": [],
    "processing_mode": "openai_llm",
}


def extract(client, auth_headers):
    response = client.post("/internal/complaints/extract", json=BODY, headers=auth_headers)

    assert response.status_code == 200
    return response.json()["data"]


def test_uses_the_llm_result_when_available(client, auth_headers, monkeypatch):
    monkeypatch.setattr(main.openai_extraction_service, "extract", lambda **_: (LLM_RESULT, USAGE))

    data = extract(client, auth_headers)

    assert data["processing_mode"] == "openai_llm"
    assert data["category"] == "DISASTER_RELIEF"


def test_falls_back_to_rules_when_the_llm_call_fails(client, auth_headers, monkeypatch):
    def boom(**_):
        raise RuntimeError("OpenAI request timed out")

    monkeypatch.setattr(main.openai_extraction_service, "extract", boom)

    data = extract(client, auth_headers)

    assert data["processing_mode"] == "rule_based_mvp"
    assert data["category"]
    assert data["severity"]


def test_falls_back_to_rules_when_the_llm_returns_an_invalid_shape(client, auth_headers, monkeypatch):
    monkeypatch.setattr(main.openai_extraction_service, "extract", lambda **_: ({"category": "x"}, USAGE))

    assert extract(client, auth_headers)["processing_mode"] == "rule_based_mvp"


def test_falls_back_to_rules_when_extraction_is_disabled(client, auth_headers, monkeypatch):
    monkeypatch.setattr(main.openai_extraction_service, "enabled", False)

    assert extract(client, auth_headers)["processing_mode"] == "rule_based_mvp"


def test_falls_back_to_rules_without_an_openai_key(client, auth_headers):
    # conftest sets an empty OPENAI_API_KEY, so the real client cannot run.
    assert extract(client, auth_headers)["processing_mode"] == "rule_based_mvp"
