import { describe, expect, it } from "vitest";

import { getModelHealthConfig } from "../../src/config/modelHealthConfig.js";
import { findBreaches } from "../../src/services/modelHealthMetrics.js";

const THRESHOLDS = { fallbackRate: 0.3, disagreementRate: 0.4, correctionRate: 0.3, psi: 0.25 };

const snapshot = (overrides = {}) => ({
  sampleCount: 100,
  aiCalls: 100,
  fallbackRate: 0.1,
  ruleMlCategoryDisagreementRate: 0.1,
  correctionRate: 0.1,
  psiCategory: 0.05,
  psiSeverity: 0.05,
  ...overrides,
});

describe("threshold breaches", () => {
  it("raises nothing when every figure is inside its threshold", () => {
    expect(findBreaches(snapshot(), THRESHOLDS, 30)).toEqual([]);
  });

  it("reports each metric that is above its threshold, with the value and the limit", () => {
    const breaches = findBreaches(
      snapshot({ fallbackRate: 0.5, psiCategory: 0.4 }),
      THRESHOLDS,
      30,
    );

    expect(breaches).toEqual([
      { metric: "fallbackRate", value: 0.5, threshold: 0.3 },
      { metric: "psiCategory", value: 0.4, threshold: 0.25 },
    ]);
  });

  it("raises nothing for a window with too few samples", () => {
    const breaches = findBreaches(
      snapshot({ sampleCount: 5, aiCalls: 5, fallbackRate: 1, correctionRate: 1 }),
      THRESHOLDS,
      30,
    );

    expect(breaches).toEqual([]);
  });

  it("judges the fallback rate on AI calls, not on scored complaints", () => {
    const breaches = findBreaches(
      snapshot({ sampleCount: 5, aiCalls: 60, fallbackRate: 0.9 }),
      THRESHOLDS,
      30,
    );

    expect(breaches.map((b) => b.metric)).toEqual(["fallbackRate"]);
  });

  it("never trips on a metric that could not be measured", () => {
    const breaches = findBreaches(
      snapshot({ psiCategory: null, psiSeverity: null, correctionRate: null, ruleMlCategoryDisagreementRate: null }),
      THRESHOLDS,
      30,
    );

    expect(breaches).toEqual([]);
  });
});

describe("model health config", () => {
  it("uses the documented defaults when nothing is set", () => {
    const config = getModelHealthConfig();

    expect(config.enabled).toBe(true);
    expect(config.sweepIntervalMs).toBe(24 * 60 * 60 * 1000);
    expect(config.minSamples).toBe(30);
    expect(config.sampleCap).toBe(5000);
    expect(config.thresholds).toEqual({ fallbackRate: 0.3, disagreementRate: 0.4, correctionRate: 0.3, psi: 0.25 });
  });

  it("can be switched off", () => {
    process.env.MODEL_HEALTH_ENABLED = "false";
    try {
      expect(getModelHealthConfig().enabled).toBe(false);
    } finally {
      delete process.env.MODEL_HEALTH_ENABLED;
    }
  });

  it("keeps the default when a rate is outside (0, 1]", () => {
    process.env.MODEL_HEALTH_MAX_FALLBACK_RATE = "30";
    process.env.MODEL_HEALTH_MAX_PSI = "-1";
    try {
      const { thresholds } = getModelHealthConfig();
      expect(thresholds.fallbackRate).toBe(0.3);
      expect(thresholds.psi).toBe(0.25);
    } finally {
      delete process.env.MODEL_HEALTH_MAX_FALLBACK_RATE;
      delete process.env.MODEL_HEALTH_MAX_PSI;
    }
  });
});
