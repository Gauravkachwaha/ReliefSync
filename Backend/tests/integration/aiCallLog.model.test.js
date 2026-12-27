import { beforeAll, describe, expect, it } from "vitest";

import AiCallLog, { AI_CALL_LOG_TTL_SECONDS } from "../../src/models/AiCallLog.js";

describe("AiCallLog model", () => {
  beforeAll(async () => {
    await AiCallLog.init();
  });

  it("expires rows 90 days after creation through a TTL index on createdAt", async () => {
    const indexes = await AiCallLog.collection.indexes();
    const ttl = indexes.find((index) => JSON.stringify(index.key) === JSON.stringify({ createdAt: 1 }));

    expect(AI_CALL_LOG_TTL_SECONDS).toBe(90 * 24 * 60 * 60);
    expect(ttl?.expireAfterSeconds).toBe(AI_CALL_LOG_TTL_SECONDS);
  });

  it("indexes createdAt with operation for the metrics aggregation", async () => {
    const indexes = await AiCallLog.collection.indexes();

    expect(indexes.some((index) => index.key?.createdAt === 1 && index.key?.operation === 1)).toBe(true);
  });

  it("rejects an unknown operation", async () => {
    await expect(AiCallLog.create({ operation: "summarise" })).rejects.toThrow();
  });

  it("stores a row with null usage when the AI call fell back", async () => {
    const row = await AiCallLog.create({
      operation: "extract",
      promptVersion: "extraction-v1",
      model: "gpt-4o-mini",
      inputTokens: null,
      outputTokens: null,
      latencyMs: null,
      costUsd: null,
      fallbackReason: "RuntimeError",
    });

    const stored = await AiCallLog.findById(row._id).lean();
    expect(stored.fallbackReason).toBe("RuntimeError");
    expect(stored.inputTokens).toBeNull();
    expect(stored.createdAt).toBeInstanceOf(Date);
    expect(stored).not.toHaveProperty("updatedAt");
  });
});
