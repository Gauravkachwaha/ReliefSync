import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { runAgent } from "../../src/agents/agentRunner.js";
import { createToolRegistry } from "../../src/agents/toolRegistry.js";
import { validateTriageProposal } from "../../src/agents/safetyGuards.js";
import { createScriptedAgentClient } from "../support/fakes.js";

const CONFIG = { maxSteps: 6, maxToolCalls: 10, timeoutMs: 30000, maxTokensPerRun: 20000 };
const ADMIN = { role: "super_admin", ngoId: null };
const NGO = { role: "ngo_admin", ngoId: "65a000000000000000000001" };
const VERIFIED_NGO = "65b000000000000000000002";
const UNVERIFIED_NGO = "65b000000000000000000003";
const DUPLICATE_CASE = "65c000000000000000000004";
const INPUT = { briefing: "Triage escalation 65a000000000000000000009. Reason: NO_ELIGIBLE_NGO." };

function registry(handler = async () => ({ found: true })) {
  return createToolRegistry([
    {
      name: "get_case",
      description: "Read a case",
      roles: ["super_admin"],
      readOnly: true,
      args: z.strictObject({ id: z.string().max(40) }),
      handler,
    },
  ]);
}

const finalOutput = (overrides = {}) => ({
  type: "final",
  final: {
    action: "NO_ACTION",
    target_id: null,
    severity: null,
    rationale: "Not enough context to act.",
    citations: ["escalation:65a000000000000000000009"],
    confidence: 0.4,
    ...overrides,
  },
});

const toolTurn = (calls) => ({
  type: "tool_calls",
  toolCalls: calls.map((call, i) => ({ id: call.id ?? `call_${i}`, name: call.name ?? "get_case", arguments: call.arguments ?? '{"id":"a"}' })),
});

// A tool result that contains the given ids, so a later proposal may cite them.
const toolReturning = (ids) => registry(async () => ({ ids }));

function run(overrides = {}) {
  return runAgent({
    agent: "escalation_triage",
    input: INPUT,
    ctx: ADMIN,
    config: CONFIG,
    registry: registry(),
    stepClient: createScriptedAgentClient([finalOutput()]),
    verifyNgo: async () => false,
    ...overrides,
  });
}

describe("runAgent stop reasons", () => {
  it("returns a proposal after a single final answer", async () => {
    const result = await run();

    expect(result.stopReason).toBe("FINAL");
    expect(result.proposal).toMatchObject({ action: "NO_ACTION", targetId: null, confidence: 0.4 });
    expect(result.usage.modelCalls).toBe(1);
  });

  it("replays tool results against the call that asked for them", async () => {
    const stepClient = createScriptedAgentClient([toolTurn([{ id: "call_7" }]), finalOutput()]);
    const handler = vi.fn(async () => ({ found: true }));

    const result = await run({ stepClient, registry: registry(handler), ctx: ADMIN });

    expect(result.stopReason).toBe("FINAL");
    expect(handler).toHaveBeenCalledTimes(1);
    const second = stepClient.calls[1].messages;
    expect(second.at(-1)).toMatchObject({ role: "tool", tool_call_id: "call_7" });
    expect(second.at(-2)).toMatchObject({ role: "assistant" });
    expect(result.steps.map((s) => s.kind)).toEqual(["MODEL", "TOOL", "MODEL"]);
  });

  it("stops at MAX_STEPS when the model never finishes", async () => {
    const stepClient = createScriptedAgentClient([toolTurn([{}]), toolTurn([{}]), toolTurn([{}])]);

    const result = await run({ stepClient, config: { ...CONFIG, maxSteps: 2 } });

    expect(result.stopReason).toBe("MAX_STEPS");
    expect(result.proposal).toBeNull();
  });

  it("stops at MAX_TOOL_CALLS before running a turn that would exceed the cap", async () => {
    const handler = vi.fn(async () => ({ found: true }));
    const stepClient = createScriptedAgentClient([toolTurn([{}, {}, {}])]);

    const result = await run({
      stepClient,
      registry: registry(handler),
      config: { ...CONFIG, maxToolCalls: 2 },
    });

    expect(result.stopReason).toBe("MAX_TOOL_CALLS");
    expect(handler).not.toHaveBeenCalled();
  });

  it("stops at TOKEN_BUDGET once the run has used too many tokens", async () => {
    const stepClient = createScriptedAgentClient([
      { ...finalOutput(), meta: { model: "scripted", inputTokens: 900, outputTokens: 200 } },
    ]);

    const result = await run({ stepClient, config: { ...CONFIG, maxTokensPerRun: 1000 } });

    expect(result.stopReason).toBe("TOKEN_BUDGET");
    expect(result.proposal).toBeNull();
  });

  it("stops at TIMEOUT when the wall clock passes the budget", async () => {
    let t = 0;
    const now = () => {
      t += 20000;
      return t;
    };

    const result = await run({ now, config: { ...CONFIG, timeoutMs: 30000 }, stepClient: createScriptedAgentClient([toolTurn([{}]), finalOutput()]) });

    expect(result.stopReason).toBe("TIMEOUT");
  });

  it("returns ERROR without leaking the client's message when a step fails", async () => {
    const stepClient = createScriptedAgentClient([new Error("upstream 500 with key sk-secret")]);

    const result = await run({ stepClient });

    expect(result.stopReason).toBe("ERROR");
    expect(JSON.stringify(result)).not.toContain("sk-secret");
  });
});

describe("runAgent guardrails", () => {
  it("blocks a tool outside the caller's role and tells the model it was refused", async () => {
    const stepClient = createScriptedAgentClient([toolTurn([{}]), finalOutput()]);
    const handler = vi.fn();

    const result = await run({ stepClient, registry: registry(handler), ctx: NGO });

    expect(handler).not.toHaveBeenCalled();
    expect(result.guardrailEvents).toContainEqual({ rule: "tool_allowlist", action: "BLOCKED_TOOL" });
    const toolMessage = stepClient.calls[1].messages.at(-1);
    expect(toolMessage.content).toBe(JSON.stringify({ error: "FORBIDDEN_TOOL" }));
  });

  it("downgrades ASSIGN_NGO to NO_ACTION when the NGO was seen in a tool result but is not VERIFIED", async () => {
    const verifyNgo = vi.fn(async () => false);
    const result = await run({
      registry: toolReturning([UNVERIFIED_NGO]),
      stepClient: createScriptedAgentClient([
        toolTurn([{}]),
        finalOutput({ action: "ASSIGN_NGO", target_id: UNVERIFIED_NGO }),
      ]),
      verifyNgo,
    });

    expect(verifyNgo).toHaveBeenCalledWith(UNVERIFIED_NGO);
    expect(result.proposal).toMatchObject({ action: "NO_ACTION", targetId: null });
    expect(result.guardrailEvents).toContainEqual({ rule: "unverified_target", action: "CLAMPED" });
  });

  it("keeps ASSIGN_NGO when the NGO is VERIFIED and came from a tool result", async () => {
    const result = await run({
      registry: toolReturning([VERIFIED_NGO]),
      stepClient: createScriptedAgentClient([toolTurn([{}]), finalOutput({ action: "ASSIGN_NGO", target_id: VERIFIED_NGO })]),
      verifyNgo: async (id) => id === VERIFIED_NGO,
    });

    expect(result.proposal).toMatchObject({ action: "ASSIGN_NGO", targetId: VERIFIED_NGO });
    expect(result.guardrailEvents).toEqual([]);
  });

  it("refuses a target the model invented, even if it would verify", async () => {
    const result = await run({
      stepClient: createScriptedAgentClient([finalOutput({ action: "ASSIGN_NGO", target_id: VERIFIED_NGO })]),
      verifyNgo: async () => true,
    });

    expect(result.proposal).toMatchObject({ action: "NO_ACTION", targetId: null });
    expect(result.guardrailEvents).toContainEqual({ rule: "ungrounded_target", action: "CLAMPED" });
  });

  it("refuses a severity that is not higher than the current one", async () => {
    const verdict = await validateTriageProposal(
      { action: "RAISE_SEVERITY", target_id: null, severity: "MEDIUM", rationale: "x", citations: [], confidence: 0.6 },
      { verifyNgo: async () => true, currentSeverity: "HIGH" },
    );

    expect(verdict.proposal).toMatchObject({ action: "NO_ACTION", severity: null });
    expect(verdict.events).toContainEqual({ rule: "severity_not_raised", action: "CLAMPED" });
  });

  it("keeps a severity raise to a higher level", async () => {
    const verdict = await validateTriageProposal(
      { action: "RAISE_SEVERITY", target_id: null, severity: "CRITICAL", rationale: "x", citations: [], confidence: 0.6 },
      { verifyNgo: async () => true, currentSeverity: "HIGH" },
    );

    expect(verdict.proposal).toMatchObject({ action: "RAISE_SEVERITY", severity: "CRITICAL" });
    expect(verdict.events).toEqual([]);
  });

  it("refuses MARK_SPAM_REVIEW for HIGH and CRITICAL cases", async () => {
    for (const currentSeverity of ["HIGH", "CRITICAL"]) {
      const verdict = await validateTriageProposal(
        { action: "MARK_SPAM_REVIEW", target_id: null, severity: null, rationale: "x", citations: [], confidence: 0.9 },
        { verifyNgo: async () => true, currentSeverity },
      );

      expect(verdict.proposal.action).toBe("NO_ACTION");
      expect(verdict.events).toContainEqual({ rule: "emergency_spam_refused", action: "CLAMPED" });
    }
  });

  it("keeps MARK_SPAM_REVIEW for a LOW case", async () => {
    const verdict = await validateTriageProposal(
      { action: "MARK_SPAM_REVIEW", target_id: null, severity: null, rationale: "x", citations: [], confidence: 0.9 },
      { verifyNgo: async () => true, currentSeverity: "LOW" },
    );

    expect(verdict.proposal.action).toBe("MARK_SPAM_REVIEW");
  });

  it("grounds MERGE_DUPLICATE targets the same way", async () => {
    const verdict = await validateTriageProposal(
      { action: "MERGE_DUPLICATE", target_id: DUPLICATE_CASE, severity: null, rationale: "x", citations: [], confidence: 0.8 },
      { verifyNgo: async () => true, groundedIds: new Set([DUPLICATE_CASE]) },
    );

    expect(verdict.proposal).toMatchObject({ action: "MERGE_DUPLICATE", targetId: DUPLICATE_CASE });
  });

  it("rejects a final answer that is outside the schema and proposes nothing", async () => {
    const result = await run({
      stepClient: createScriptedAgentClient([{ type: "final", final: { action: "MARK_SPAM", rationale: "x" } }]),
    });

    expect(result.stopReason).toBe("GUARDRAIL");
    expect(result.proposal).toBeNull();
    expect(result.guardrailEvents).toEqual([{ rule: "output_schema", action: "REJECTED_PROPOSAL" }]);
  });

  it("never proposes an action outside the seven triage actions", async () => {
    const verdict = await validateTriageProposal(
      { action: "LOWER_SEVERITY", target_id: null, severity: null, rationale: "x", citations: [], confidence: 0.5 },
      { verifyNgo: async () => true },
    );

    expect(verdict.proposal).toBeNull();
  });

  it("clamps out-of-range confidence and records it", async () => {
    const verdict = await validateTriageProposal(
      { action: "NO_ACTION", target_id: null, severity: null, rationale: "x", citations: [], confidence: 1.7 },
      { verifyNgo: async () => false },
    );

    expect(verdict.proposal.confidence).toBe(1);
    expect(verdict.events).toContainEqual({ rule: "confidence_range", action: "CLAMPED" });
  });
});
