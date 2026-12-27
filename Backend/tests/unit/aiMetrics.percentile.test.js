import { describe, expect, it } from "vitest";

import { nearestRankIndex } from "../../src/services/aiMetricsService.js";

describe("nearest-rank percentile index", () => {
  it.each([
    [1, 50, 0],
    [1, 95, 0],
    [3, 50, 1],
    [3, 95, 2],
    [10, 50, 4],
    [10, 95, 9],
    [20, 95, 18],
  ])("for %i samples at p%i returns index %i", (count, percentile, index) => {
    expect(nearestRankIndex(count, percentile)).toBe(index);
  });
});
