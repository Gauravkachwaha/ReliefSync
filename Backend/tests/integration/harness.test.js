import { describe, expect, it } from "vitest";

import { createComplaint, createNgoMember } from "../support/factories.js";
import { createFakeRedis, mockAiService, useRedisClient } from "../support/fakes.js";
import aiService from "../../src/services/aiService.js";
import aiWorkflowCacheService from "../../src/services/aiWorkflowCacheService.js";

describe("test support", () => {
  it("creates linked NGO members and complaints", async () => {
    const { ngo, user } = await createNgoMember("admin");
    const complaint = await createComplaint();

    expect(String(user.ngoId)).toBe(String(ngo._id));
    expect(complaint.status).toBe("NGOS_NOTIFIED");
  });

  it("fakes redis and the AI service", async () => {
    const redis = createFakeRedis();
    useRedisClient(redis);
    mockAiService({ pingFastApiService: async () => ({ ok: true }) });

    const client = await aiWorkflowCacheService.getClient();
    expect(await client.set("k", "1", { condition: "NX" })).toBe("OK");
    expect(await client.set("k", "2", { condition: "NX" })).toBeNull();
    await expect(aiService.pingFastApiService()).resolves.toEqual({ ok: true });
    await expect(aiService.extractStructuredData("x")).rejects.toMatchObject({ status: 503 });
  });
});
