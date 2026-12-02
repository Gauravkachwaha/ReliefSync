import { beforeEach, describe, expect, it } from "vitest";

import Complaint from "../../src/models/Complaint.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import complaintService from "../../src/services/complaintService.js";
import { createNgo } from "../support/factories.js";
import { extractionResult, mockAiService, useRedisUnavailable } from "../support/fakes.js";

const submit = (text = "Two people are injured near the main market and need first aid") =>
  complaintService.createGuestComplaint({ text, locationHint: "Lucknow", sourceType: "TEXT" });

const stored = async (result) => Complaint.findOne({ complaintId: result.complaintId });

describe("complaint intake pipeline", () => {
  beforeEach(() => {
    useRedisUnavailable();
  });

  describe("when the AI service is fully unavailable", () => {
    beforeEach(() => {
      mockAiService();
    });

    it("never leaves a complaint stuck in PROCESSING", async () => {
      const result = await submit();

      expect(result.status).not.toBe("PROCESSING");
      expect(result.complaintId).toMatch(/^RS-/);
    });

    it("falls back to a generic category and routes to NGOs that cover it", async () => {
      const ngo = await createNgo({ supportedCategories: ["GENERAL_SUPPORT"] });

      const result = await submit();
      const complaint = await stored(result);

      expect(complaint).toMatchObject({
        category: "GENERAL_SUPPORT",
        severity: "MEDIUM",
        classificationPolicyStatus: "ML_UNAVAILABLE",
        mlSpamStatus: "UNAVAILABLE",
        status: "NGOS_NOTIFIED",
      });
      expect(complaint.classificationPolicyFlags).toContain("AI_EXTRACTION_FAILED");

      const offers = await NgoCaseOffer.find({ complaintId: complaint._id });
      expect(offers.map((offer) => String(offer.ngoId))).toEqual([String(ngo._id)]);
    });

    it("stays ready for routing when no NGO is eligible", async () => {
      const result = await submit();

      expect((await stored(result)).status).toBe("READY_FOR_ROUTING");
    });
  });

  describe("when the AI service works", () => {
    it("routes only to verified NGOs that support the category", async () => {
      mockAiService({ extractStructuredData: async () => extractionResult() });

      const verified = await createNgo({ supportedCategories: ["MEDICAL_SUPPORT"] });
      await createNgo({ supportedCategories: ["MEDICAL_SUPPORT"], verificationStatus: "PENDING" });
      await createNgo({ supportedCategories: ["MEDICAL_SUPPORT"], verificationStatus: "REJECTED" });
      await createNgo({ supportedCategories: ["FOOD_RELIEF"] });

      const result = await submit();
      const complaint = await stored(result);

      expect(complaint.status).toBe("NGOS_NOTIFIED");

      const offers = await NgoCaseOffer.find({ complaintId: complaint._id });
      expect(offers.map((offer) => String(offer.ngoId))).toEqual([String(verified._id)]);
    });

    it("keeps the ML audit fields even when the rule category wins", async () => {
      mockAiService({
        extractStructuredData: async () => extractionResult({ category: "FOOD_RELIEF", severity: "HIGH" }),
        classifyComplaintInShadowMode: async () => ({
          modelName: "zero-shot-test",
          shadowMode: true,
          category: { label: "MEDICAL_SUPPORT", confidence: 0.6, rankedScores: [] },
          severity: { label: "LOW", confidence: 0.99, rankedScores: [] },
        }),
      });
      await createNgo({ supportedCategories: ["FOOD_RELIEF"] });

      const complaint = await stored(await submit());

      expect(complaint).toMatchObject({
        category: "FOOD_RELIEF",
        severity: "HIGH",
        finalCategorySource: "RULE",
        finalSeveritySource: "RULE",
        mlClassificationStatus: "SCORED",
        mlPredictedCategory: "MEDICAL_SUPPORT",
        mlPredictedSeverity: "LOW",
        mlClassifierModelName: "zero-shot-test",
      });
      expect(complaint.mlCategoryConfidence).toBeCloseTo(0.6);
    });

    it("stops at NEEDS_CLARIFICATION without dispatching", async () => {
      mockAiService({
        extractStructuredData: async () =>
          extractionResult({
            needsClarification: true,
            clarificationQuestions: ["Where exactly are you?"],
          }),
      });
      await createNgo();

      const complaint = await stored(await submit());

      expect(complaint.status).toBe("NEEDS_CLARIFICATION");
      expect(await NgoCaseOffer.countDocuments()).toBe(0);
    });
  });

  it("stores only a hash of the tracking token", async () => {
    mockAiService();

    const result = await submit();
    const complaint = await Complaint.findOne({ complaintId: result.complaintId }).select(
      "+guestTrackingTokenHash",
    );

    expect(result.trackingToken).toHaveLength(64);
    expect(complaint.guestTrackingTokenHash).not.toBe(result.trackingToken);
    expect(complaint.guestTrackingTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(complaint.toObject())).not.toContain(result.trackingToken);
  });
});
