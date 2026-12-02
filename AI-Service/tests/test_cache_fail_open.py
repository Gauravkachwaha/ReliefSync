import json

import pytest
import redis
from redis.exceptions import ConnectionError as RedisConnectionError

from services.cache_service import RedisCacheService

PAYLOAD = {"modelName": "m", "normalizedTextSha256": "abc"}


class FakeRedis:
    def __init__(self) -> None:
        self.store: dict[str, str] = {}

    def ping(self) -> bool:
        return True

    def get(self, key):
        return self.store.get(key)

    def set(self, key, value, ex=None):
        self.store[key] = value
        return True

    def close(self) -> None:
        pass


class BrokenRedis(FakeRedis):
    def get(self, key):
        raise RedisConnectionError("connection reset")

    def set(self, key, value, ex=None):
        raise RedisConnectionError("connection reset")


def make_cache(monkeypatch, client=None, enabled="true"):
    monkeypatch.setenv("REDIS_CACHE_ENABLED", enabled)
    cache = RedisCacheService()

    def from_url(*_args, **_kwargs):
        if client is None:
            raise RedisConnectionError("connection refused")

        return client

    monkeypatch.setattr(redis.Redis, "from_url", staticmethod(from_url))

    return cache


def test_round_trips_values_when_redis_is_up(monkeypatch):
    cache = make_cache(monkeypatch, FakeRedis())

    assert cache.set_json("spam", PAYLOAD, {"classification": "HAM"}) is True
    assert cache.get_json("spam", PAYLOAD) == {"classification": "HAM"}


def test_misses_cleanly_when_redis_is_unreachable(monkeypatch):
    cache = make_cache(monkeypatch, client=None)

    assert cache.get_json("spam", PAYLOAD) is None
    assert cache.set_json("spam", PAYLOAD, {"x": 1}) is False
    assert cache.get_health()["status"] == "unavailable"


def test_swallows_errors_raised_mid_request(monkeypatch):
    cache = make_cache(monkeypatch, BrokenRedis())

    assert cache.get_json("spam", PAYLOAD) is None
    assert cache.set_json("spam", PAYLOAD, {"x": 1}) is False


def test_does_nothing_when_disabled(monkeypatch):
    cache = make_cache(monkeypatch, FakeRedis(), enabled="false")

    assert cache.get_json("spam", PAYLOAD) is None
    assert cache.set_json("spam", PAYLOAD, {"x": 1}) is False
    assert cache.get_health()["status"] == "disabled"


def test_ignores_corrupt_cached_values(monkeypatch):
    client = FakeRedis()
    cache = make_cache(monkeypatch, client)
    client.store[cache.get_cache_key("spam", PAYLOAD)] = "{not json"

    assert cache.get_json("spam", PAYLOAD) is None


def test_ignores_cached_values_that_are_not_objects(monkeypatch):
    client = FakeRedis()
    cache = make_cache(monkeypatch, client)
    client.store[cache.get_cache_key("spam", PAYLOAD)] = json.dumps([1, 2, 3])

    assert cache.get_json("spam", PAYLOAD) is None


def test_keys_are_hashed_and_never_contain_raw_text(monkeypatch):
    cache = make_cache(monkeypatch, FakeRedis())
    payload = {"text": "my phone number is 9876543210"}

    key = cache.get_cache_key("spam", payload)

    assert "9876543210" not in key
    assert key.startswith(f"{cache.key_prefix}:spam:")


def test_keys_are_stable_regardless_of_payload_order(monkeypatch):
    cache = make_cache(monkeypatch, FakeRedis())

    assert cache.get_cache_key("spam", {"a": 1, "b": 2}) == cache.get_cache_key("spam", {"b": 2, "a": 1})


@pytest.mark.parametrize("namespace", ["spam", "embedding", "classifier"])
def test_namespaces_do_not_collide(monkeypatch, namespace):
    cache = make_cache(monkeypatch, FakeRedis())

    assert cache.get_cache_key(namespace, PAYLOAD) != cache.get_cache_key("other", PAYLOAD)


def test_model_endpoints_still_answer_when_the_cache_is_down(client, auth_headers, monkeypatch):
    """A cache outage must never turn into a failed prediction."""
    from services.spam_model_service import spam_model_service
    import services.cache_service as cache_module

    broken = make_cache(monkeypatch, BrokenRedis())
    monkeypatch.setattr(cache_module, "cache_service", broken)
    monkeypatch.setattr(
        spam_model_service,
        "predict",
        lambda text: {"classification": "HAM", "spamProbability": 0.01, "cacheHit": False},
    )

    response = client.post(
        "/internal/ml/spam/predict",
        json={"text": "water is rising in our street"},
        headers=auth_headers,
    )

    assert response.status_code == 200
