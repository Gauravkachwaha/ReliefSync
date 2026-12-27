import { beforeEach, describe, expect, it, vi } from "vitest";

import Complaint from "../../src/models/Complaint.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import complaintService from "../../src/services/complaintService.js";
import complaintSpamScreeningService from "../../src/services/complaintSpamScreeningService.js";
import semanticDuplicateService from "../../src/services/semanticDuplicateService.js";
import aiService from "../../src/services/aiService.js";
import { createNgo } from "../support/factories.js";
import { extractionResult, mockAiService, useRedisUnavailable } from "../support/fakes.js";

const blockedScreening = {
  finalSpamDecision: "BLOCK",
  finalSpamScore: 0.99,
  ruleFlags: ["TEST_BLOCK"],
  ruleSpamScore: 0.99,
  ruleSpamDecision: "BLOCK",
  mlSpamStatus: "UNAVAILABLE",
  mlSpamProbability: null,
  mlSpamClassification: null,
  mlSpamRawLabel: null,
  mlSpamRawScore: null,
  mlSpamModelName: null,
  mlSpamScoredAt: null,
  mlSpamShadowMode: true,
};

const cleanDuplicateCheck = {
  semanticEmbedding: [],
  semanticEmbeddingModelName: null,
  semanticEmbeddingCreatedAt: null,
  semanticDuplicateStatus: "NO_MATCH",
  semanticDuplicateOfComplaintId: null,
  semanticDuplicateScore: null,
  semanticDuplicateCheckedAt: new Date(),
};

// Stage 1: a real citizen report that the AI asks a follow-up question about.
async function submitAndAwaitClarification() {
  mockAiService({
    extractStructuredData: async () =>
      extractionResult({
        needsClarification: true,
        clarificationQuestions: ["Where exactly are you?"],
      }),
  });

  const result = await complaintService.createGuestComplaint({
    text: "Two people are injured near the main market and need first aid",
    locationHint: "Lucknow",
    sourceType: "TEXT",
  });

  const complaint = await Complaint.findOne({ complaintId: result.complaintId });
  expect(complaint.status).toBe("NEEDS_CLARIFICATION");

  return result;
}

describe("clarification answers go through spam screening", () => {
  beforeEach(() => {
    useRedisUnavailable();
    vi.restoreAllMocks();
  });

  it("does not dispatch a spammy clarification and ends BLOCKED", async () => {
    const first = await submitAndAwaitClarification();
    await createNgo({ supportedCategories: ["MEDICAL_SUPPORT"] });

    // The stage-one submission already called extraction through this same spy.
    const extractionSpy = vi.spyOn(aiService, "extractStructuredData");
    extractionSpy.mockClear();
    const screenSpy = vi
      .spyOn(complaintSpamScreeningService, "screenComplaintText")
      .mockResolvedValue(blockedScreening);
    vi.spyOn(semanticDuplicateService, "checkForPossibleDuplicate").mockResolvedValue(
      cleanDuplicateCheck,
    );

    await complaintService.submitClarification({
      complaintId: first.complaintId,
      trackingToken: first.trackingToken,
      additionalText: "Buy cheap pills now, click this link",
    });

    const complaint = await Complaint.findOne({ complaintId: first.complaintId });

    expect(screenSpy).toHaveBeenCalledTimes(1);
    expect(extractionSpy).not.toHaveBeenCalled();
    expect(complaint.status).toBe("BLOCKED");
    expect(await NgoCaseOffer.countDocuments({ complaintId: complaint._id })).toBe(0);
  });
});
