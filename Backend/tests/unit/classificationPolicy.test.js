import { afterEach, describe, expect, it } from "vitest";

import policyService from "../../src/services/complaintClassificationPolicyService.js";

const scored = (overrides = {}) => ({
  mlClassificationStatus: "SCORED",
  mlPredictedCategory: "MEDICAL_SUPPORT",
  mlCategoryConfidence: 0.95,
  mlPredictedSeverity: "HIGH",
  mlSeverityConfidence: 0.9,
  ...overrides,
});

const resolve = (ruleCategory, ruleSeverity, classifierAudit) =>
  policyService.resolve({ ruleCategory, ruleSeverity, classifierAudit });

describe("classification policy", () => {
  afterEach(() => {
    delete process.env.ML_CLASSIFICATION_POLICY_ENABLED;
  });

  describe("with the ML policy enabled", () => {
    const enable = () => {
      process.env.ML_CLASSIFICATION_POLICY_ENABLED = "true";
    };

    it.each([
      ["CRITICAL", "LOW"],
      ["CRITICAL", "MEDIUM"],
      ["HIGH", "LOW"],
      ["HIGH", "MEDIUM"],
      ["MEDIUM", "LOW"],
    ])("never lowers a %s rule severity when the model says %s", (ruleSeverity, mlSeverity) => {
      enable();

      const result = resolve(
        "MEDICAL_SUPPORT",
        ruleSeverity,
        scored({ mlPredictedSeverity: mlSeverity, mlSeverityConfidence: 0.999 }),
      );

      expect(result.severity).toBe(ruleSeverity);
      expect(result.finalSeveritySource).toBe("RULE");
    });

    it("promotes severity when the model is confident and higher", () => {
      enable();

      const result = resolve(
        "MEDICAL_SUPPORT",
        "MEDIUM",
        scored({ mlPredictedSeverity: "CRITICAL", mlSeverityConfidence: 0.8 }),
      );

      expect(result.severity).toBe("CRITICAL");
      expect(result.finalSeveritySource).toBe("ML");
      expect(result.classificationPolicyFlags).toContain("ML_SEVERITY_PROMOTED");
    });

    it("does not promote on a low-confidence prediction", () => {
      enable();

      const result = resolve(
        "MEDICAL_SUPPORT",
        "MEDIUM",
        scored({ mlPredictedSeverity: "CRITICAL", mlSeverityConfidence: 0.5 }),
      );

      expect(result.severity).toBe("MEDIUM");
    });

    it("uses the model category only when the rule category is generic", () => {
      enable();

      const result = resolve("GENERAL_SUPPORT", "MEDIUM", scored({ mlPredictedSeverity: "MEDIUM" }));

      expect(result.category).toBe("MEDICAL_SUPPORT");
      expect(result.finalCategorySource).toBe("ML");
    });

    it("requires human review, not silent rerouting, on a confident category conflict", () => {
      enable();

      const result = resolve(
        "FOOD_RELIEF",
        "HIGH",
        scored({ mlPredictedCategory: "MEDICAL_SUPPORT", mlCategoryConfidence: 0.97 }),
      );

      expect(result.category).toBe("FOOD_RELIEF");
      expect(result.classificationReviewRequired).toBe(true);
      expect(result.classificationPolicyStatus).toBe("CONFLICT_REVIEW_REQUIRED");
    });

    it("falls back to the rules when the model was not scored", () => {
      enable();

      const result = resolve("FOOD_RELIEF", "HIGH", { mlClassificationStatus: "UNAVAILABLE" });

      expect(result).toMatchObject({
        category: "FOOD_RELIEF",
        severity: "HIGH",
        classificationPolicyStatus: "ML_UNAVAILABLE",
      });
    });
  });

  it("uses rules only when the policy is disabled", () => {
    const result = resolve(
      "GENERAL_SUPPORT",
      "LOW",
      scored({ mlPredictedSeverity: "CRITICAL", mlSeverityConfidence: 0.99 }),
    );

    expect(result).toMatchObject({
      category: "GENERAL_SUPPORT",
      severity: "LOW",
      finalCategorySource: "RULE",
      finalSeveritySource: "RULE",
    });
  });

  it("normalises invalid rule values to safe defaults", () => {
    const result = resolve("nonsense", "nonsense", { mlClassificationStatus: "NOT_RUN" });

    expect(result).toMatchObject({ category: "GENERAL_SUPPORT", severity: "MEDIUM" });
  });
});
