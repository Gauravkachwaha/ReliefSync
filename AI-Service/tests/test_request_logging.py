import json
import logging

from fastapi.testclient import TestClient

from main import app
from services.logging_setup import JsonFormatter, resolve_request_id

client = TestClient(app)


def test_resolve_request_id_keeps_safe_and_replaces_unsafe():
    assert resolve_request_id("trace-abc.1") == "trace-abc.1"
    assert resolve_request_id('bad id"{x}') != 'bad id"{x}'
    assert len(resolve_request_id("a" * 65)) == 36
    assert len(resolve_request_id(None)) == 36


def test_response_echoes_incoming_request_id():
    response = client.get("/health", headers={"X-Request-Id": "trace-9"})
    assert response.headers["x-request-id"] == "trace-9"


def test_logs_json_with_request_id_and_never_logs_the_service_key(caplog):
    records = []

    class Capture(logging.Handler):
        def emit(self, record):
            records.append(JsonFormatter().format(record))

    logger = logging.getLogger("reliefsync.ai")
    handler = Capture()
    logger.addHandler(handler)
    try:
        client.get("/internal/ping", headers={"X-Request-Id": "trace-log", "X-Service-Key": "super-secret-key"})
    finally:
        logger.removeHandler(handler)

    lines = [json.loads(r) for r in records]
    entry = next(line for line in lines if line["msg"] == "request completed")
    assert entry["requestId"] == "trace-log"
    assert entry["path"] == "/internal/ping"
    assert "durationMs" in entry
    assert "super-secret-key" not in "".join(records)
