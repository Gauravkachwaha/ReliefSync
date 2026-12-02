import { afterEach, describe, expect, it } from "vitest";

import screeningService from "../../src/services/complaintSpamScreeningService.js";

const policy = (overrides) =>
  screeningService.applyHybridPolicy({
    text: "Nothing special here",
    ruleSpamScore: 0.9,
    ruleSpamDecision: "BLOCK",
    mlSpamStatus: "SCORED",
    mlSpamProbability: 0.99,
    ruleFlags: ["PROMOTIONAL_TERMS"],
    ...overrides,
  });

describe("hybrid spam policy", () => {
  afterEach(() => {
    delete process.env.ML_SPAM_POLICY_ENABLED;
  });

  describe("when the ML policy is enabled", () => {
    const enable = () => {
      process.env.ML_SPAM_POLICY_ENABLED = "true";
    };

    it("never auto-blocks emergency language, even when rules and ML both say spam", () => {
      enable();

      const result = policy({ text: "Fire in our building, people injured, madad chahiye" });

      expect(result.finalSpamDecision).toBe("HOLD_FOR_REVIEW");
      expect(result.finalFlags).toEqual(
        expect.arrayContaining(["EMERGENCY_PROTECTION_ACTIVE", "RULE_BLOCK_DOWNGRADED_TO_REVIEW"]),
      );
    });

    it("does not let a high ML score turn an allowed emergency report into a block", () => {
      enable();

      const result = policy({
        text: "Flood water entering homes, need rescue",
        ruleSpamDecision: "ALLOW",
        ruleSpamScore: 0.1,
        mlSpamProbability: 0.999,
      });

      expect(result.finalSpamDecision).toBe("ALLOW");
    });

    it.each(["fire", "flood", "earthquake", "injured", "bleeding", "rescue", "bachao", "baadh"])(
      "protects reports mentioning '%s'",
      (term) => {
        enable();

        const result = policy({ text: `Please help, ${term} nearby` });

        expect(result.finalSpamDecision).not.toBe("BLOCK");
      },
    );

    it("blocks only when the rules block and the model strongly agrees", () => {
      enable();

      expect(policy({ mlSpamProbability: 0.99 }).finalSpamDecision).toBe("BLOCK");
    });

    it("sends rule/ML disagreement to human review instead of blocking", () => {
      enable();

      const result = policy({ mlSpamProbability: 0.5 });

      expect(result.finalSpamDecision).toBe("HOLD_FOR_REVIEW");
      expect(result.finalFlags).toContain("RULE_ML_DISAGREEMENT_REVIEW");
    });

    it("never blocks on the model alone", () => {
      enable();

      const result = policy({
        ruleSpamDecision: "ALLOW",
        ruleSpamScore: 0,
        mlSpamProbability: 1,
      });

      expect(result.finalSpamDecision).toBe("HOLD_FOR_REVIEW");
      expect(result.finalFlags).toContain("ML_SUSPICIOUS_REVIEW");
    });

    it("allows clean text the model also considers clean", () => {
      enable();

      const result = policy({
        ruleSpamDecision: "ALLOW",
        ruleSpamScore: 0,
        mlSpamProbability: 0.05,
      });

      expect(result.finalSpamDecision).toBe("ALLOW");
    });
  });

  describe("when the ML policy is disabled or the model is unavailable", () => {
    it("keeps the rule decision when the policy is off", () => {
      expect(policy({}).finalSpamDecision).toBe("BLOCK");
    });

    it("keeps the rule decision when the model was not scored", () => {
      process.env.ML_SPAM_POLICY_ENABLED = "true";

      const result = policy({ mlSpamStatus: "UNAVAILABLE", mlSpamProbability: null });

      expect(result.finalSpamDecision).toBe("BLOCK");
    });
  });

  it("detects emergency terms case-insensitively", () => {
    expect(screeningService.findEmergencySignals("FLOOD and Fire")).toEqual(["fire", "flood"]);
  });
});
