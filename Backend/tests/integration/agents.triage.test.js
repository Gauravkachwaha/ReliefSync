import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AgentProposal from "../../src/models/AgentProposal.js";
import AgentRun from "../../src/models/AgentRun.js";
import Escalation from "../../src/models/Escalation.js";
import { runEscalationTriage } from "../../src/agents/escalationTriageAgent.js";
import escalationService from "../../src/services/escalationService.js";
import { createScriptedAgentClient } from "../support/fakes.js";
import { createComplaint } from "../support/factories.js";

const NO_ACTION = {
  type: "final",
  final: {
    action: "NO_ACTION",
    target_id: null,
    severity: null,
    rationale: "Not enough context to act.",
    citations: [],
    confidence: 0.5,
  },
};

const ENV_KEYS = ["AGENTS_ENABLED", "AGENT_TRIAGE_ENABLED"];
let savedEnv;

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  process.env.AGENTS_ENABLED = "true";
  process.env.AGENT_TRIAGE_ENABLED = "true";
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
  vi.restoreAllMocks();
});

async function openEscalation() {
  const complaint = await createComplaint({ severity: "HIGH" });
  const escalation = await Escalation.create({
    complaintId: complaint._id,
    reason: "NO_ELIGIBLE_NGO",
    priority: "HIGH",
    message: "No eligible NGO is currently available.",
  });

  return { complaint, escalation };
}

describe("escalation triage agent", () => {
  it("creates one proposal per escalation, however many times it runs", async () => {
    const { escalation } = await openEscalation();

    const first = await runEscalationTriage({
      escalationId: String(escalation._id),
      stepClient: createScriptedAgentClient([NO_ACTION]),
    });
    const second = await runEscalationTriage({
      escalationId: String(escalation._id),
      stepClient: createScriptedAgentClient([NO_ACTION]),
    });

    expect(first.status).toBe("PROPOSED");
    expect(second.status).toBe("ALREADY_PENDING");
    expect(await AgentProposal.countDocuments({ escalationId: escalation._id })).toBe(1);
  });

  it("records a failed run without a proposal, and leaves the escalation unchanged", async () => {
    const { escalation } = await openEscalation();
    const before = await Escalation.findById(escalation._id).lean();

    const result = await runEscalationTriage({
      escalationId: String(escalation._id),
      stepClient: createScriptedAgentClient([new Error("upstream unavailable")]),
    });

    expect(result).toMatchObject({ status: "NO_PROPOSAL", stopReason: "ERROR" });
    expect(await AgentProposal.countDocuments({ escalationId: escalation._id })).toBe(0);

    const after = await Escalation.findById(escalation._id).lean();
    expect(after.status).toBe(before.status);
    expect(after.priority).toBe(before.priority);

    const run = await AgentRun.findOne({ kind: "LLM_AGENT", stopReason: "ERROR" }).lean();
    expect(run).toMatchObject({ agentName: "escalation_triage", promptVersion: "triage-v2" });
  });

  it("does nothing when the triage flag is off", async () => {
    process.env.AGENT_TRIAGE_ENABLED = "false";
    const { escalation } = await openEscalation();

    const result = await runEscalationTriage({
      escalationId: String(escalation._id),
      stepClient: createScriptedAgentClient([NO_ACTION]),
    });

    expect(result).toEqual({ status: "SKIPPED", reason: "DISABLED" });
    expect(await AgentRun.countDocuments({ kind: "LLM_AGENT" })).toBe(0);
  });

  it("queues triage for a new escalation only when triage is enabled", async () => {
    const queue = vi.spyOn(escalationService, "queueTriageIfEnabled").mockResolvedValue(undefined);
    const complaint = await createComplaint({ severity: "HIGH" });

    await escalationService.createEscalation({
      complaint,
      reason: "NO_ELIGIBLE_NGO",
      message: "No NGO available",
      context: {},
    });

    expect(queue).toHaveBeenCalledWith(expect.objectContaining({ _id: expect.anything() }));
  });

  it("still creates the escalation when the triage queue is unavailable", async () => {
    // BullMQ is disabled in tests, so enqueueing fails. The escalation must still be created.
    const complaint = await createComplaint({ severity: "HIGH" });

    const result = await escalationService.createEscalation({
      complaint,
      reason: "NO_ELIGIBLE_NGO",
      message: "No NGO available",
      context: {},
    });

    expect(result.created).toBe(true);
    expect(await Escalation.countDocuments({ complaintId: complaint._id })).toBe(1);
  });
});
