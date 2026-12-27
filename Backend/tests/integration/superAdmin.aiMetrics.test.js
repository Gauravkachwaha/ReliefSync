import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import AiCallLog from "../../src/models/AiCallLog.js";
import { authHeader, createNgo, createUser } from "../support/factories.js";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("super admin AI metrics", () => {
  let app;
  let superAdmin;

  beforeEach(async () => {
    app = createApp();
    superAdmin = await createUser({ role: "super_admin" });
    await AiCallLog.deleteMany({});
  });

  const get = (url, user = superAdmin) => {
    const req = request(app).get(url);
    return user ? req.set(authHeader(user)) : req;
  };

  const seedRows = async () => {
    await AiCallLog.create([
      {
        operation: "extract",
        promptVersion: "extraction-v1",
        model: "gpt-4o-mini",
        inputTokens: 100,
        outputTokens: 20,
        latencyMs: 100,
        costUsd: 0.001,
      },
      {
        operation: "classify",
        promptVersion: "classifier-v1",
        model: "gpt-4o-mini",
        inputTokens: 200,
        outputTokens: 40,
        latencyMs: 200,
        costUsd: 0.002,
      },
      {
        operation: "extract",
        promptVersion: "extraction-v1",
        model: "rule_based_mvp",
        inputTokens: null,
        outputTokens: null,
        latencyMs: 900,
        costUsd: null,
        fallbackReason: "RuntimeError",
      },
    ]);
  };

  it("returns totals, fallback rate, latency percentiles and per-version use", async () => {
    await seedRows();

    const res = await get("/api/super-admin/ai-metrics");

    expect(res.status).toBe(200);
    const { data } = res.body;
    expect(data.totals).toMatchObject({
      calls: 3,
      inputTokens: 300,
      outputTokens: 60,
      costUsd: 0.003,
      costedCalls: 2,
      fallbacks: 1,
      fallbackRate: 0.3333,
    });
    expect(data.latency).toEqual({ p50Ms: 200, p95Ms: 900, samples: 3 });

    const byVersion = Object.fromEntries(data.byPromptVersion.map((v) => [v.promptVersion, v]));
    expect(byVersion["extraction-v1"]).toMatchObject({ calls: 2, inputTokens: 100 });
    expect(byVersion["classifier-v1"]).toMatchObject({ calls: 1, inputTokens: 200 });
    expect(byVersion[null]).toBeUndefined();
  });

  it("groups cost by UTC day and reports null cost when no row had prices", async () => {
    await AiCallLog.create({ operation: "extract", inputTokens: 5, outputTokens: 5, latencyMs: 10, costUsd: null });

    const { data } = (await get("/api/super-admin/ai-metrics")).body;

    expect(data.costPerDay).toHaveLength(1);
    expect(data.costPerDay[0]).toMatchObject({ calls: 1, costUsd: null });
    expect(data.totals.costUsd).toBeNull();
  });

  it("returns empty totals and null percentiles for a range with no calls", async () => {
    const from = new Date(Date.now() - 3 * DAY_MS).toISOString();
    const to = new Date(Date.now() - 2 * DAY_MS).toISOString();

    const res = await get(`/api/super-admin/ai-metrics?from=${from}&to=${to}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totals).toMatchObject({ calls: 0, fallbackRate: null, costUsd: null });
    expect(res.body.data.latency).toEqual({ p50Ms: null, p95Ms: null, samples: 0 });
    expect(res.body.data.costPerDay).toEqual([]);
  });

  it("only counts rows inside the requested range", async () => {
    await AiCallLog.create({ operation: "extract", inputTokens: 1, outputTokens: 1, latencyMs: 1, costUsd: null });
    const old = await AiCallLog.create({ operation: "extract", inputTokens: 999, outputTokens: 1, latencyMs: 1, costUsd: null });
    await AiCallLog.collection.updateOne({ _id: old._id }, { $set: { createdAt: new Date(Date.now() - 30 * DAY_MS) } });

    const from = new Date(Date.now() - 7 * DAY_MS).toISOString();
    const { data } = (await get(`/api/super-admin/ai-metrics?from=${from}`)).body;

    expect(data.totals.calls).toBe(1);
    expect(data.totals.inputTokens).toBe(1);
  });

  it("rejects a range where from is not before to", async () => {
    const same = "2026-12-01T00:00:00.000Z";

    const res = await get(`/api/super-admin/ai-metrics?from=${same}&to=${same}`);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a range longer than 90 days", async () => {
    const res = await get("/api/super-admin/ai-metrics?from=2026-01-01T00:00:00.000Z&to=2026-12-01T00:00:00.000Z");

    expect(res.status).toBe(400);
    expect(res.body.errors[0].message).toMatch(/90 days/);
  });

  it("rejects a malformed date", async () => {
    const res = await get("/api/super-admin/ai-metrics?from=yesterday");

    expect(res.status).toBe(400);
    expect(res.body.errors[0].message).toBe("from and to must be ISO dates");
  });

  it("returns 401 without a token", async () => {
    const res = await get("/api/super-admin/ai-metrics", null);

    expect(res.status).toBe(401);
  });

  it("returns 403 to a non-super-admin user", async () => {
    const admin = await createUser({ role: "admin", ngo: await createNgo() });

    const res = await get("/api/super-admin/ai-metrics", admin);

    expect(res.status).toBe(403);
  });
});
