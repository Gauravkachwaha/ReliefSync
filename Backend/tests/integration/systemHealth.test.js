import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import NotificationLog from "../../src/models/NotificationLog.js";
import metricsService from "../../src/services/metricsService.js";
import { SystemHealthService } from "../../src/services/systemHealthService.js";
import { authHeader, createNgoMember, createUser } from "../support/factories.js";

const fakeQueue = ({ counts = {}, waitingAgeMs = null, failed = [] } = {}) => () => ({
  getJobCounts: async () => ({ waiting: 0, active: 0, delayed: 0, failed: 0, ...counts }),
  getWaiting: async () => (waitingAgeMs === null ? [] : [{ timestamp: Date.now() - waitingAgeMs }]),
  getFailed: async () => failed,
});

describe("metrics", () => {
  beforeEach(() => metricsService.reset());
  afterEach(() => metricsService.reset());

  it("computes AI percentiles and timeouts", () => {
    [100, 200, 300, 400, 1000].forEach((durationMs) => metricsService.recordAiCall({ durationMs }));
    metricsService.recordAiCall({ durationMs: 30000, timedOut: true, failed: true });

    const stats = metricsService.getAiStats();
    expect(stats.samples).toBe(6);
    expect(stats.p50Ms).toBe(300);
    expect(stats.p95Ms).toBe(30000);
    expect(stats.timeouts).toBe(1);
  });

  it("computes the 5xx rate over a window", () => {
    for (let i = 0; i < 18; i += 1) metricsService.recordRequest(200);
    metricsService.recordRequest(500);
    metricsService.recordRequest(503);

    expect(metricsService.getApiErrorRate()).toMatchObject({ requests: 20, serverErrors: 2, rate: 0.1 });
  });
});

describe("SystemHealthService", () => {
  beforeEach(() => metricsService.reset());

  it("reports healthy queues with no alerts", async () => {
    const service = new SystemHealthService({ getQueues: () => [["background", fakeQueue()]] });
    const health = await service.getSystemHealth();

    expect(health.queues[0]).toMatchObject({ name: "background", available: true, oldestWaitingAgeMs: 0 });
    expect(health.stalled).toEqual([]);
  });

  it("raises plain-language alerts for delay, failures, stuck notifications and AI timeouts", async () => {
    await NotificationLog.collection.insertOne({
      type: "TEST", channel: "CONSOLE", recipientType: "NGO", subject: "s", message: "m",
      status: "QUEUED", createdAt: new Date(Date.now() - 60 * 60 * 1000), updatedAt: new Date(),
    });
    metricsService.recordAiCall({ durationMs: 30000, timedOut: true, failed: true });

    const service = new SystemHealthService({
      getQueues: () => [
        ["background", fakeQueue({ waitingAgeMs: 10 * 60 * 1000, counts: { failed: 2 }, failed: [{ id: "1", name: "x", failedReason: "boom", attemptsMade: 3 }] })],
        ["escalation", () => { throw new Error("Redis unavailable"); }],
      ],
    });
    const health = await service.getSystemHealth();

    expect(health.stuckNotifications).toBe(1);
    expect(health.queues[0].recentFailed[0].failedReason).toBe("boom");
    expect(health.queues[1]).toMatchObject({ available: false });
    const text = health.stalled.join("\n");
    expect(text).toMatch(/waiting 10 min/);
    expect(text).toMatch(/2 failed job/);
    expect(text).toMatch(/stuck in QUEUED/);
    expect(text).toMatch(/AI service timed out/);
    expect(text).toMatch(/escalation.*unavailable/);
  });
});

describe("GET /api/super-admin/system-health", () => {
  it("is limited to super admins and never fails when Redis is down", async () => {
    const app = createApp();
    const { user: ngoAdmin } = await createNgoMember("admin");
    const superAdmin = await createUser({ role: "super_admin" });

    expect((await request(app).get("/api/super-admin/system-health")).status).toBe(401);
    expect((await request(app).get("/api/super-admin/system-health").set(authHeader(ngoAdmin))).status).toBe(403);

    const res = await request(app).get("/api/super-admin/system-health").set(authHeader(superAdmin));
    expect(res.status).toBe(200);
    expect(res.body.data.queues.map((q) => q.name)).toEqual(["background", "escalation"]);
    expect(Array.isArray(res.body.data.stalled)).toBe(true);
  });
});
