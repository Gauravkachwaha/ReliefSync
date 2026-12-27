import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { createComplaint, DEFAULT_TRACKING_TOKEN } from "../support/factories.js";

describe("tracking shows clarification questions only while awaiting an answer", () => {
  let app;

  beforeEach(() => {
    app = createApp();
  });

  function track(complaintId) {
    return request(app)
      .get(`/api/public/complaints/${complaintId}`)
      .set("X-Tracking-Token", DEFAULT_TRACKING_TOKEN);
  }

  it("returns the agent's questions and language while NEEDS_CLARIFICATION", async () => {
    const complaint = await createComplaint({
      status: "NEEDS_CLARIFICATION",
      clarificationCount: 1,
      clarificationQuestions: ["कौन सा इलाका है?", "कितने लोग हैं?"],
      clarificationLanguage: "hi",
      aiExtractedData: { needsClarification: true, clarificationQuestions: ["Which area?"] },
    });

    const res = await track(complaint.complaintId);

    expect(res.status).toBe(200);
    expect(res.body.data.clarificationQuestions).toEqual(["कौन सा इलाका है?", "कितने लोग हैं?"]);
    expect(res.body.data.clarificationLanguage).toBe("hi");
  });

  it("falls back to the extraction questions when the agent stored none", async () => {
    const complaint = await createComplaint({
      status: "NEEDS_CLARIFICATION",
      clarificationCount: 1,
      aiExtractedData: { needsClarification: true, clarificationQuestions: ["Which area?"] },
    });

    const res = await track(complaint.complaintId);

    expect(res.body.data.clarificationQuestions).toEqual(["Which area?"]);
    expect(res.body.data.clarificationLanguage).toBeNull();
  });

  it("hides stored questions once the complaint has moved on", async () => {
    const complaint = await createComplaint({
      status: "READY_FOR_ROUTING",
      clarificationCount: 1,
      clarificationQuestions: ["Which area?"],
      clarificationLanguage: "en",
      aiExtractedData: { needsClarification: true, clarificationQuestions: ["Which area?"] },
    });

    const res = await track(complaint.complaintId);

    expect(res.body.data.clarificationQuestions).toEqual([]);
    expect(res.body.data.clarificationLanguage).toBeNull();
  });
});
