import { beforeEach, describe, expect, it, vi } from "vitest";

import Complaint from "../../src/models/Complaint.js";
import complaintService from "../../src/services/complaintService.js";
import complaintSpamScreeningService from "../../src/services/complaintSpamScreeningService.js";
import semanticDuplicateService from "../../src/services/semanticDuplicateService.js";
import aiService from "../../src/services/aiService.js";
import { extractionResult, mockAiService, useRedisUnavailable } from "../support/fakes.js";

const cleanScreening = {
  finalSpamDecision: "ALLOW",
  finalSpamScore: 0.01,
  ruleFlags: [],
  ruleSpamScore: 0.01,
  ruleSpamDecision: "ALLOW",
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

function answer(first, additionalText) {
  return complaintService.submitClarification({
    complaintId: first.complaintId,
    trackingToken: first.trackingToken,
    additionalText,
  });
}

describe("clarification answers are atomic and capped", () => {
  beforeEach(() => {
    useRedisUnavailable();
    vi.restoreAllMocks();
    vi.spyOn(complaintSpamScreeningService, "screenComplaintText").mockResolvedValue(
      cleanScreening,
    );
    vi.spyOn(semanticDuplicateService, "checkForPossibleDuplicate").mockResolvedValue(
      cleanDuplicateCheck,
    );
  });

  it("lets only one of two concurrent answers run the pipeline", async () => {
    const first = await submitAndAwaitClarification();

    // Hold the first answer inside extraction so it still owns the claim
    // when the second answer arrives.
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const extractionSpy = vi
      .spyOn(aiService, "extractStructuredData")
      .mockImplementation(async () => {
        await gate;
        return extractionResult({ needsClarification: false });
      });
    extractionSpy.mockClear();

    const winner = answer(first, "Near gate 2 of the bus stand");

    await vi.waitFor(() => expect(extractionSpy).toHaveBeenCalledTimes(1));

    await expect(answer(first, "Near gate 2 of the bus stand")).rejects.toMatchObject({
      status: 409,
    });

    release();
    await winner;

    expect(extractionSpy).toHaveBeenCalledTimes(1);
  });

  it("runs a round that is still under the cap", async () => {
    const first = await submitAndAwaitClarification();
    await Complaint.updateOne({ complaintId: first.complaintId }, { clarificationCount: 2 });

    const extractionSpy = vi
      .spyOn(aiService, "extractStructuredData")
      .mockResolvedValue(extractionResult({ needsClarification: false }));
    extractionSpy.mockClear();

    await answer(first, "Near gate 2 of the bus stand");

    const complaint = await Complaint.findOne({ complaintId: first.complaintId });
    expect(extractionSpy).toHaveBeenCalledTimes(1);
    expect(complaint.clarificationCount).toBe(3);
  });

  it("sends the round after the cap to review without running the pipeline", async () => {
    const first = await submitAndAwaitClarification();
    await Complaint.updateOne({ complaintId: first.complaintId }, { clarificationCount: 3 });

    const extractionSpy = vi.spyOn(aiService, "extractStructuredData");
    extractionSpy.mockClear();

    const result = await answer(first, "Near gate 2 of the bus stand");

    const complaint = await Complaint.findOne({ complaintId: first.complaintId });
    expect(result.status).toBe("REVIEW_REQUIRED");
    expect(complaint.status).toBe("REVIEW_REQUIRED");
    expect(extractionSpy).not.toHaveBeenCalled();
  });
});
