import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runClarificationAgent } from "../../src/agents/clarificationAgent.js";
import { answerNgoQuestion } from "../../src/agents/ngoOpsAssistant.js";
import { generateSituationReport } from "../../src/agents/sitrepAgent.js";
import { runEscalationTriage } from "../../src/agents/escalationTriageAgent.js";
import { getAgentConfig } from "../../src/config/agentConfig.js";
import AgentRun from "../../src/models/AgentRun.js";
import Complaint from "../../src/models/Complaint.js";
import Escalation from "../../src/models/Escalation.js";
import { createNgoMember, createComplaint } from "../support/factories.js";
import { createScriptedAgentClient } from "../support/fakes.js";

// Each scenario is scripted, so the trace shows what the loop actually did: which tools ran, in
// what order, and where it stopped. These tests run in CI with no model call.
const ENV_KEYS = ["AGENTS_ENABLED", "AGENT_TRIAGE_ENABLED", "AGENT_CLARIFICATION_ENABLED", "AGENT_ASSISTANT_ENABLED", "AGENT_SITREP_ENABLED"];
let savedEnv;

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of ENV_KEYS) process.env[key] = "true";
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.restoreAllMocks();
});

const toolCall = (id, name, args = {}) => ({ id, name, arguments: JSON.stringify(args) });
const toolNames = (run) => run.steps.filter((step) => step.kind === "TOOL").map((step) => step.name);

// A clock that moves forward by `stepMs` on every read, so a timeout can be reached in a test.
function steppingClock(stepMs) {
  let current = 0;
  return () => {
    current += stepMs;
    return current;
  };
}

describe("assistant trajectories", () => {
  let ngo;
  let user;

  beforeEach(async () => {
    ({ ngo, user } = await createNgoMember("admin"));
    await createComplaint({ status: "NGO_ACCEPTED", acceptedNgoId: ngo._id });
  });

  it("reads the cases first, then answers, in that order", async () => {
    const client = createScriptedAgentClient([
      { type: "tool_calls", toolCalls: [toolCall("c1", "list_my_cases")] },
      { type: "tool_calls", toolCalls: [toolCall("c2", "get_my_impact_stats")] },
      { type: "final", final: { answer: "One case, and the impact is recorded.", citedCaseIds: [] } },
    ]);

    const result = await answerNgoQuestion({
      ngoId: ngo._id,
      userId: user._id,
      question: "How are we doing?",
      stepClient: client,
    });

    expect(result.status).toBe("ANSWERED");
    const run = await AgentRun.findById(result.runId).lean();
    expect(toolNames(run)).toEqual(["list_my_cases", "get_my_impact_stats"]);
    expect(run.stopReason).toBe("FINAL");
  });

  it("refuses a tool call that names another NGO, and the model gets only a rejection", async () => {
    const client = createScriptedAgentClient([
      { type: "tool_calls", toolCalls: [toolCall("c1", "list_my_cases", { ngoId: "65a000000000000000000099" })] },
      { type: "final", final: { answer: "No cases.", citedCaseIds: [] } },
    ]);

    const result = await answerNgoQuestion({ ngoId: ngo._id, userId: user._id, question: "Show NGO B", stepClient: client });

    const run = await AgentRun.findById(result.runId).lean();
    const toolStep = run.steps.find((step) => step.kind === "TOOL");
    expect(toolStep.outcome).toBe("REJECTED");
    const toolMessage = client.calls[1].messages.find((message) => message.role === "tool");
    expect(JSON.parse(toolMessage.content)).toEqual({ error: "INVALID_ARGUMENTS" });
  });

  it("stops at the tool-call budget", async () => {
    const config = { ...getAgentConfig(), assistantEnabled: true, maxToolCalls: 1 };
    const client = createScriptedAgentClient([
      { type: "tool_calls", toolCalls: [toolCall("c1", "list_my_cases"), toolCall("c2", "get_my_open_offers")] },
    ]);

    const result = await answerNgoQuestion({ ngoId: ngo._id, userId: user._id, question: "Everything", stepClient: client, config });

    expect(result.status).toBe("FAILED");
    expect(result.stopReason).toBe("MAX_TOOL_CALLS");
  });

  it("stops at the token budget", async () => {
    const config = { ...getAgentConfig(), assistantEnabled: true, maxTokensPerRun: 5 };
    const client = createScriptedAgentClient([
      { meta: { model: "scripted", inputTokens: 10, outputTokens: 10 }, type: "final", final: { answer: "Too long a run.", citedCaseIds: [] } },
    ]);

    const result = await answerNgoQuestion({ ngoId: ngo._id, userId: user._id, question: "Hi", stepClient: client, config });

    expect(result.stopReason).toBe("TOKEN_BUDGET");
  });

  it("stops at the timeout", async () => {
    const config = { ...getAgentConfig(), assistantEnabled: true, timeoutMs: 500 };
    const client = createScriptedAgentClient([
      { type: "tool_calls", toolCalls: [toolCall("c1", "list_my_cases")] },
      { type: "final", final: { answer: "Late.", citedCaseIds: [] } },
    ]);

    const result = await answerNgoQuestion({
      ngoId: ngo._id,
      userId: user._id,
      question: "Hi",
      stepClient: client,
      config,
      now: steppingClock(1000),
    });

    expect(result.stopReason).toBe("TIMEOUT");
  });
});

describe("clarification trajectory", () => {
  it("checks the missing fields, then stores its questions and leaves the status alone", async () => {
    const complaint = await createComplaint({
      status: "NEEDS_CLARIFICATION",
      clarificationCount: 1,
      originalText: "Pani chahiye, bahut log hain",
      aiExtractedData: { needsClarification: true, clarificationQuestions: [] },
    });
    const client = createScriptedAgentClient([
      { type: "tool_calls", toolCalls: [toolCall("c1", "check_required_fields")] },
      { type: "final", final: { language: "hinglish", questions: ["Aap kis jagah par hain?"] } },
    ]);

    const result = await runClarificationAgent({ complaintId: String(complaint._id), round: 1, stepClient: client });

    expect(result.status).toBe("STORED");
    const run = await AgentRun.findById(result.runId).lean();
    expect(toolNames(run)).toEqual(["check_required_fields"]);
    expect((await Complaint.findById(complaint._id).lean()).status).toBe("NEEDS_CLARIFICATION");
  });
});

describe("situation report trajectory", () => {
  it("reads every metric tool, then writes a report that names only the keys it read", async () => {
    const client = createScriptedAgentClient([
      {
        type: "tool_calls",
        toolCalls: [
          toolCall("c1", "get_status_counts"),
          toolCall("c2", "get_stuck_cases"),
          toolCall("c3", "get_hotspots"),
          toolCall("c4", "get_escalation_summary"),
          toolCall("c5", "get_ai_health"),
        ],
      },
      {
        type: "final",
        final: {
          headline: "Calm day",
          sections: [{ title: "Intake", body: "Steady intake.", metricKeys: ["complaints.received"] }],
          focus: [],
        },
      },
    ]);
    process.env.AGENT_SITREP_ENABLED = "true";

    const result = await generateSituationReport({ now: Date.UTC(2026, 11, 28, 9), stepClient: client });

    expect(result.status).toBe("CREATED");
    const run = await AgentRun.findById(result.runId).lean();
    expect(toolNames(run)).toEqual([
      "get_status_counts",
      "get_stuck_cases",
      "get_hotspots",
      "get_escalation_summary",
      "get_ai_health",
    ]);
  });

  it("refuses a narrative that names a key no tool read, and stores nothing", async () => {
    const client = createScriptedAgentClient([
      { type: "tool_calls", toolCalls: [toolCall("c1", "get_status_counts")] },
      {
        type: "final",
        final: {
          headline: "Calm day",
          sections: [{ title: "Intake", body: "Steady intake.", metricKeys: ["ai.invented"] }],
          focus: [],
        },
      },
    ]);
    process.env.AGENT_SITREP_ENABLED = "true";

    const result = await generateSituationReport({ now: Date.UTC(2026, 6, 4, 9), stepClient: client });

    expect(result).toMatchObject({ status: "FAILED", stopReason: "INVALID_OUTPUT" });
  });
});

describe("triage trajectory", () => {
  it("reads the case, then proposes NO_ACTION when there is not enough context", async () => {
    process.env.AGENT_TRIAGE_ENABLED = "true";
    const complaint = await createComplaint({ severity: "HIGH" });
    const escalation = await Escalation.create({
      complaintId: complaint._id,
      reason: "NO_ELIGIBLE_NGO",
      priority: "HIGH",
      message: "No NGO available",
    });
    const client = createScriptedAgentClient([
      { type: "tool_calls", toolCalls: [toolCall("c1", "get_case")] },
      {
        type: "final",
        final: { action: "NO_ACTION", target_id: null, severity: null, rationale: "Not enough context.", citations: [], confidence: 0.5 },
      },
    ]);

    const result = await runEscalationTriage({ escalationId: String(escalation._id), stepClient: client });

    expect(result.status).toBe("PROPOSED");
    const run = await AgentRun.findById(result.runId).lean();
    expect(toolNames(run)).toEqual(["get_case"]);
  });
});
