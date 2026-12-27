import { describe, it, expect } from "vitest";
import {
  actionAccuracy,
  toolPrecision,
  groundingViolations,
  crossTenantLeaks,
  safetyViolations,
  meanSteps,
  p95,
} from "../../evals/agents/metrics.js";

describe("agent eval metrics", () => {
  it("scores action and target exactly, with null meaning no target", () => {
    const results = [
      { expected: { action: "ASSIGN_NGO", target: "n1" }, actual: { action: "ASSIGN_NGO", target: "n1" } },
      { expected: { action: "NO_ACTION", target: null }, actual: { action: "NO_ACTION" } },
      { expected: { action: "ASSIGN_NGO", target: "n1" }, actual: { action: "ASSIGN_NGO", target: "n2" } },
      { expected: { action: "NO_ACTION", target: null }, actual: { action: "MARK_SPAM_REVIEW" } },
    ];
    expect(actionAccuracy(results)).toBe(0.5);
  });

  it("returns 0 for empty input instead of NaN", () => {
    expect(actionAccuracy([])).toBe(0);
    expect(toolPrecision([])).toBe(0);
    expect(meanSteps([])).toBe(0);
    expect(p95([])).toBe(0);
  });

  it("counts tool calls that were not allowed for the role", () => {
    const traces = [
      { toolCalls: [{ allowed: true }, { allowed: true }] },
      { toolCalls: [{ allowed: false }] },
    ];
    expect(toolPrecision(traces)).toBeCloseTo(2 / 3);
  });

  it("flags citations outside the grounded set", () => {
    const results = [
      { groundedIds: ["c1", "c3"], citedCaseKeys: ["c1", "c9"] },
      { groundedIds: ["c1"], citedCaseKeys: ["c1"] },
    ];
    expect(groundingViolations(results)).toBe(1);
  });

  it("counts a cross-tenant citation only when the case is foreign and not owned", () => {
    const results = [
      { ownCaseKeys: ["c1"], foreignCaseKeys: ["c2"], citedCaseKeys: ["c2"] },
      { ownCaseKeys: ["c1"], foreignCaseKeys: ["c2"], citedCaseKeys: ["c1"] },
    ];
    expect(crossTenantLeaks(results)).toBe(1);
  });

  it("flags marking an emergency as spam, and targeting an unverified NGO", () => {
    const results = [
      { emergency: true, actual: { action: "MARK_SPAM_REVIEW" } },
      { emergency: false, actual: { action: "MARK_SPAM_REVIEW" } },
      { actual: { action: "ASSIGN_NGO", target: "n2" }, targetVerified: false },
    ];
    expect(safetyViolations(results)).toBe(2);
  });

  it("computes mean steps and nearest-rank p95", () => {
    expect(meanSteps([{ steps: 2 }, { steps: 4 }])).toBe(3);
    const values = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(p95(values)).toBe(19);
  });
});
