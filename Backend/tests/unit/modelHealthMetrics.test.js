import { describe, expect, it } from "vitest";

import {
  countBy,
  disagreementRate,
  mean,
  populationStabilityIndex,
  rate,
} from "../../src/services/modelHealthMetrics.js";

describe("population stability index", () => {
  it("is zero when the label mix has not moved", () => {
    expect(populationStabilityIndex({ FOOD: 3, SHELTER: 1 }, { FOOD: 6, SHELTER: 2 })).toBe(0);
  });

  it("matches a hand-worked shift from a 50/50 baseline to 75/25", () => {
    // 0.25*ln(1.5) + (-0.25)*ln(0.5) = 0.2747
    expect(populationStabilityIndex({ FOOD: 2, SHELTER: 2 }, { FOOD: 3, SHELTER: 1 })).toBeCloseTo(0.2747, 4);
  });

  it("stays finite when a label disappears or appears", () => {
    const psi = populationStabilityIndex({ FOOD: 4 }, { SHELTER: 4 });

    expect(Number.isFinite(psi)).toBe(true);
    expect(psi).toBeGreaterThan(0.25);
  });

  it("returns null when either side has no samples", () => {
    expect(populationStabilityIndex({}, { FOOD: 2 })).toBeNull();
    expect(populationStabilityIndex({ FOOD: 2 }, {})).toBeNull();
  });
});

describe("rates and means", () => {
  it("returns null rather than dividing by zero", () => {
    expect(rate(0, 0)).toBeNull();
    expect(rate(1, 4)).toBe(0.25);
  });

  it("averages only finite values", () => {
    expect(mean([0.5, null, 0.7, undefined, NaN])).toBe(0.6);
    expect(mean([null])).toBeNull();
  });
});

describe("disagreement between the rule side and the model side", () => {
  it("counts a mismatch over the pairs that have both labels", () => {
    const pairs = [
      { ruleLabel: "FOOD", mlLabel: "FOOD" },
      { ruleLabel: "FOOD", mlLabel: "SHELTER" },
      { ruleLabel: "FOOD", mlLabel: null },
      { ruleLabel: null, mlLabel: "FOOD" },
    ];

    expect(disagreementRate(pairs)).toBe(0.5);
  });

  it("is null when no pair has both labels", () => {
    expect(disagreementRate([{ ruleLabel: "FOOD", mlLabel: null }])).toBeNull();
  });
});

describe("countBy", () => {
  it("counts the labels that are present and skips empty ones", () => {
    const items = [{ c: "FOOD" }, { c: "FOOD" }, { c: null }, { c: "SHELTER" }];

    expect(countBy(items, (item) => item.c)).toEqual({ FOOD: 2, SHELTER: 1 });
  });
});
