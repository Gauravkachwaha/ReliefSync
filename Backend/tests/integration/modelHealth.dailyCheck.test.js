import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Complaint from "../../src/models/Complaint.js";
import ModelHealthSnapshot from "../../src/models/ModelHealthSnapshot.js";
import NotificationLog from "../../src/models/NotificationLog.js";
import modelHealthService from "../../src/services/modelHealthService.js";
import { createComplaint } from "../support/factories.js";

// Runs the check for the UTC day before this instant.
const NOW = new Date("2026-12-28T03:00:00.000Z");
const INSIDE_WINDOW = new Date("2026-12-27T12:00:00.000Z");

describe("daily model health check", () => {
  beforeEach(async () => {
    vi.stubEnv("MODEL_HEALTH_MIN_SAMPLES", "2");
    await Promise.all([
      Complaint.deleteMany({}),
      ModelHealthSnapshot.deleteMany({}),
      NotificationLog.deleteMany({}),
    ]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // Every complaint disagrees between the extraction and the shadow model, so the rate is 1.0.
  const seedDisagreeingComplaints = () =>
    Promise.all(
      [1, 2, 3].map(() =>
        createComplaint({
          status: "NGOS_NOTIFIED",
          mlClassifierScoredAt: INSIDE_WINDOW,
          aiExtractedData: { category: "FOOD_RELIEF", severity: "HIGH" },
          mlPredictedCategory: "SHELTER_SUPPORT",
          mlPredictedSeverity: "HIGH",
          category: "FOOD_RELIEF",
          severity: "HIGH",
        }),
      ),
    );

  it("covers the previous UTC day and alerts the super admin once when a threshold is crossed", async () => {
    await seedDisagreeingComplaints();

    const result = await modelHealthService.runDailyCheck({ now: NOW });

    expect(result.windowKey).toBe("2026-12-27");
    expect(result.alerted).toBe(true);
    expect(result.breaches.map((b) => b.metric)).toContain("ruleMlCategoryDisagreementRate");

    const alerts = await NotificationLog.find({ type: "MODEL_DRIFT_ALERT" }).lean();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      recipientType: "SUPER_ADMIN",
      idempotencyKey: "model-health-2026-12-27",
    });
  });

  it("does not duplicate the snapshot or the alert when the job runs again", async () => {
    await seedDisagreeingComplaints();

    await modelHealthService.runDailyCheck({ now: NOW });
    const second = await modelHealthService.runDailyCheck({ now: NOW });

    expect(second.created).toBe(false);
    expect(await ModelHealthSnapshot.countDocuments({ windowKey: "2026-12-27" })).toBe(1);
    expect(await NotificationLog.countDocuments({ type: "MODEL_DRIFT_ALERT" })).toBe(1);
  });

  it("stores the snapshot but sends no alert when every figure is within its threshold", async () => {
    const result = await modelHealthService.runDailyCheck({ now: NOW });

    expect(result.alerted).toBe(false);
    expect(await ModelHealthSnapshot.countDocuments({ windowKey: "2026-12-27" })).toBe(1);
    expect(await NotificationLog.countDocuments({ type: "MODEL_DRIFT_ALERT" })).toBe(0);
  });

  it("does nothing when the check is switched off", async () => {
    vi.stubEnv("MODEL_HEALTH_ENABLED", "false");

    const result = await modelHealthService.runDailyCheck({ now: NOW });

    expect(result).toEqual({ skipped: true });
    expect(await ModelHealthSnapshot.countDocuments({})).toBe(0);
  });
});
