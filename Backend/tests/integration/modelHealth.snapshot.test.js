import { beforeEach, describe, expect, it } from "vitest";

import AiCallLog from "../../src/models/AiCallLog.js";
import Complaint from "../../src/models/Complaint.js";
import LabelEvent from "../../src/models/LabelEvent.js";
import ModelHealthSnapshot from "../../src/models/ModelHealthSnapshot.js";
import modelHealthService from "../../src/services/modelHealthService.js";
import { createComplaint, createUser } from "../support/factories.js";

const WINDOW_START = new Date("2026-12-27T00:00:00.000Z");
const WINDOW_END = new Date("2026-12-28T00:00:00.000Z");
const INSIDE = new Date("2026-12-27T12:00:00.000Z");

// Forces createdAt, since mongoose timestamps would otherwise stamp the real clock.
const placeAt = async (Model, ids, when) =>
  Model.collection.updateMany({ _id: { $in: ids } }, { $set: { createdAt: when } });

const scored = (overrides) =>
  createComplaint({
    status: "NGOS_NOTIFIED",
    mlClassifierScoredAt: INSIDE,
    ...overrides,
  });

describe("model health snapshot for one window", () => {
  beforeEach(async () => {
    await Promise.all([
      Complaint.deleteMany({}),
      AiCallLog.deleteMany({}),
      LabelEvent.deleteMany({}),
      ModelHealthSnapshot.deleteMany({}),
    ]);
  });

  it("computes distributions, confidence, disagreement, fallback and correction rates", async () => {
    const reviewer = await createUser({ role: "super_admin" });
    const complaints = await Promise.all([
      scored({
        category: "FOOD_RELIEF", severity: "HIGH",
        aiExtractedData: { category: "FOOD_RELIEF", severity: "HIGH" },
        mlPredictedCategory: "FOOD_RELIEF", mlCategoryConfidence: 0.8,
        mlPredictedSeverity: "HIGH", mlSeverityConfidence: 0.6,
      }),
      scored({
        category: "FOOD_RELIEF", severity: "CRITICAL",
        aiExtractedData: { category: "FOOD_RELIEF", severity: "CRITICAL" },
        mlPredictedCategory: "SHELTER_SUPPORT", mlCategoryConfidence: 0.6,
        mlPredictedSeverity: "CRITICAL", mlSeverityConfidence: 0.8,
      }),
      scored({
        category: "SHELTER_SUPPORT", severity: "LOW",
        aiExtractedData: { category: "SHELTER_SUPPORT", severity: "LOW" },
        mlPredictedCategory: "SHELTER_SUPPORT", mlCategoryConfidence: 0.4,
        mlPredictedSeverity: "LOW", mlSeverityConfidence: 0.4,
      }),
      scored({
        category: "FOOD_RELIEF", severity: "HIGH",
        aiExtractedData: { category: "FOOD_RELIEF", severity: "HIGH" },
        mlPredictedCategory: "FOOD_RELIEF", mlCategoryConfidence: 0.5,
        mlPredictedSeverity: "MEDIUM", mlSeverityConfidence: 0.5,
      }),
    ]);

    const calls = await AiCallLog.create([
      { operation: "extract", fallbackReason: null },
      { operation: "extract", fallbackReason: null },
      { operation: "extract", fallbackReason: null },
      { operation: "extract", fallbackReason: "RuntimeError" },
    ]);
    await placeAt(AiCallLog, calls.map((c) => c._id), INSIDE);

    const [correction] = await LabelEvent.create([
      {
        complaintId: complaints[1]._id,
        task: "category",
        humanLabel: "SHELTER_SUPPORT",
        source: "CLASSIFICATION_CORRECTION",
        reviewerId: reviewer._id,
      },
    ]);
    await placeAt(LabelEvent, [correction._id], INSIDE);

    const { snapshot, created } = await modelHealthService.computeSnapshot({
      windowStart: WINDOW_START,
      windowEnd: WINDOW_END,
    });

    expect(created).toBe(true);
    expect(snapshot).toMatchObject({
      windowKey: "2026-12-27",
      sampleCount: 4,
      sampleCapped: false,
      categoryDistribution: { FOOD_RELIEF: 3, SHELTER_SUPPORT: 1 },
      severityDistribution: { HIGH: 2, CRITICAL: 1, LOW: 1 },
      meanCategoryConfidence: 0.575,
      meanSeverityConfidence: 0.575,
      ruleMlCategoryDisagreementRate: 0.25,
      ruleMlSeverityDisagreementRate: 0.25,
      aiCalls: 4,
      fallbackRate: 0.25,
      correctionRate: 0.25,
      psiCategory: null,
      previousWindowKey: null,
    });
  });

  it("measures category drift against the previous window's snapshot", async () => {
    await ModelHealthSnapshot.create({
      windowKey: "2026-12-26",
      windowStart: new Date("2026-12-26T00:00:00.000Z"),
      windowEnd: WINDOW_START,
      categoryDistribution: { FOOD_RELIEF: 2, SHELTER_SUPPORT: 2 },
      severityDistribution: { HIGH: 4 },
    });
    await Promise.all([
      scored({ category: "FOOD_RELIEF", severity: "HIGH" }),
      scored({ category: "FOOD_RELIEF", severity: "HIGH" }),
      scored({ category: "FOOD_RELIEF", severity: "HIGH" }),
      scored({ category: "SHELTER_SUPPORT", severity: "HIGH" }),
    ]);

    const { snapshot } = await modelHealthService.computeSnapshot({
      windowStart: WINDOW_START,
      windowEnd: WINDOW_END,
    });

    expect(snapshot.previousWindowKey).toBe("2026-12-26");
    // Baseline 50/50 against 75/25: 0.25*ln(1.5) + (-0.25)*ln(0.5)
    expect(snapshot.psiCategory).toBeCloseTo(0.2747, 4);
    expect(snapshot.psiSeverity).toBe(0);
  });

  it("is idempotent: a repeated run returns the stored snapshot and writes nothing new", async () => {
    await scored({ category: "FOOD_RELIEF", severity: "HIGH" });

    const first = await modelHealthService.computeSnapshot({ windowStart: WINDOW_START, windowEnd: WINDOW_END });
    const second = await modelHealthService.computeSnapshot({ windowStart: WINDOW_START, windowEnd: WINDOW_END });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(String(second.snapshot._id)).toBe(String(first.snapshot._id));
    expect(await ModelHealthSnapshot.countDocuments({ windowKey: "2026-12-27" })).toBe(1);
  });

  it("returns empty figures, not errors, for a window with no activity", async () => {
    const { snapshot } = await modelHealthService.computeSnapshot({ windowStart: WINDOW_START, windowEnd: WINDOW_END });

    expect(snapshot).toMatchObject({
      sampleCount: 0,
      fallbackRate: null,
      correctionRate: null,
      ruleMlCategoryDisagreementRate: null,
      meanCategoryConfidence: null,
    });
  });
});
