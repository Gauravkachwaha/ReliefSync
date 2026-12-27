import { beforeEach, describe, expect, it, vi } from "vitest";

import aiService from "../../src/services/aiService.js";
import aiWorkflowCacheService from "../../src/services/aiWorkflowCacheService.js";
import { createFakeRedis, useRedisClient } from "../support/fakes.js";

const compute = (value) => async () => value;

describe("rule-based extraction fallbacks are not cached", () => {
  let redis;

  beforeEach(() => {
    vi.restoreAllMocks();
    redis = createFakeRedis();
    useRedisClient(redis);
  });

  it("does not store a result that shouldCache rejects", async () => {
    const result = await aiWorkflowCacheService.getOrCompute({
      namespace: "test",
      payload: { text: "fallback" },
      ttlSeconds: 60,
      compute: compute({ processing_mode: "rule_based_mvp" }),
      shouldCache: (value) => value.processing_mode === "openai_llm",
    });

    expect(result.processing_mode).toBe("rule_based_mvp");
    expect(redis.store.size).toBe(0);
  });

  it("stores a result that shouldCache accepts", async () => {
    await aiWorkflowCacheService.getOrCompute({
      namespace: "test",
      payload: { text: "llm" },
      ttlSeconds: 60,
      compute: compute({ processing_mode: "openai_llm" }),
      shouldCache: (value) => value.processing_mode === "openai_llm",
    });

    expect(redis.store.size).toBe(1);
  });

  it("still stores every result when no shouldCache is given", async () => {
    await aiWorkflowCacheService.getOrCompute({
      namespace: "test",
      payload: { text: "anything" },
      ttlSeconds: 60,
      compute: compute({ processing_mode: "rule_based_mvp" }),
    });

    expect(redis.store.size).toBe(1);
  });

  it("extraction caches only results produced by the LLM", async () => {
    const spy = vi.spyOn(aiWorkflowCacheService, "getOrCompute").mockResolvedValue({});

    await aiService.extractStructuredData("Two people are injured near the market", "Lucknow");

    const { shouldCache } = spy.mock.calls[0][0];
    expect(shouldCache({ processing_mode: "rule_based_mvp" })).toBe(false);
    expect(shouldCache({ processing_mode: "openai_llm" })).toBe(true);
  });
});
