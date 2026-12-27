import { afterEach, describe, expect, it, vi } from "vitest";

import aiCallLogRepository from "../../src/repositories/aiCallLogRepository.js";
import aiService from "../../src/services/aiService.js";

const META = {
  promptVersion: "extraction-v1",
  model: "gpt-4o-mini",
  inputTokens: 120,
  outputTokens: 40,
  latencyMs: 350,
  costUsd: null,
  fallbackReason: null,
};

const flushPromises = () => new Promise((resolve) => setImmediate(resolve));

describe("AI call usage is recorded without affecting the request", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stores the usage fields for the complaint and drops anything else in meta", async () => {
    const create = vi.spyOn(aiCallLogRepository, "create").mockResolvedValue({});

    aiService.recordAiCallLog({
      complaintId: "64b000000000000000000001",
      operation: "extract",
      meta: { ...META, text: "raw complaint text must never be stored" },
    });
    await flushPromises();

    expect(create).toHaveBeenCalledTimes(1);
    const entry = create.mock.calls[0][0];
    expect(entry).toEqual({
      complaintId: "64b000000000000000000001",
      operation: "extract",
      ...META,
    });
    expect(entry).not.toHaveProperty("text");
  });

  it("does nothing when the AI response carries no meta", async () => {
    const create = vi.spyOn(aiCallLogRepository, "create").mockResolvedValue({});

    aiService.recordAiCallLog({ complaintId: null, operation: "classify", meta: undefined });
    await flushPromises();

    expect(create).not.toHaveBeenCalled();
  });

  it("does not throw or reject when the write fails", async () => {
    vi.spyOn(aiCallLogRepository, "create").mockRejectedValue(new Error("mongo unavailable"));

    expect(() =>
      aiService.recordAiCallLog({ complaintId: null, operation: "classify", meta: META }),
    ).not.toThrow();

    // An unhandled rejection would fail the test run; flushing proves it is caught.
    await flushPromises();
  });
});
