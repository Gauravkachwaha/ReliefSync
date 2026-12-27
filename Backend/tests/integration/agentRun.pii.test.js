import { beforeEach, describe, expect, it } from "vitest";

import AgentRun from "../../src/models/AgentRun.js";
import complaintService from "../../src/services/complaintService.js";
import { extractionResult, mockAiService, useRedisUnavailable } from "../support/fakes.js";

const COMPLAINT_TEXT = "Family trapped on the roof near Hazratganj, call 9876543210 urgently";

describe("agent run logs do not keep complaint text", () => {
  beforeEach(() => {
    useRedisUnavailable();
    mockAiService({ extractStructuredData: async () => extractionResult() });
  });

  it("writes intake and clarification runs without the raw complaint text or its phone number", async () => {
    await complaintService.createGuestComplaint({
      text: COMPLAINT_TEXT,
      locationHint: "Lucknow",
      sourceType: "TEXT",
    });

    const runs = await AgentRun.find({}).lean();
    expect(runs.length).toBeGreaterThan(0);

    const serialised = JSON.stringify(runs);
    expect(serialised).not.toContain("9876543210");
    expect(serialised).not.toContain("Hazratganj");
    expect(serialised).not.toContain(COMPLAINT_TEXT);
  });

  it("keeps a length and a short hash so a run can still be matched to its input", async () => {
    await complaintService.createGuestComplaint({
      text: COMPLAINT_TEXT,
      locationHint: "Lucknow",
      sourceType: "TEXT",
    });

    const [run] = await AgentRun.find({ agentType: "Complaint Intake Agent" }).lean();
    const args = run.toolCalls[0].args;

    expect(args.textLength).toBe(COMPLAINT_TEXT.length);
    expect(args.textSha256Prefix).toMatch(/^[a-f0-9]{16}$/);
    expect(args).not.toHaveProperty("text");
  });
});
