import { describe, expect, it } from "vitest";

import AgentRun, { AGENT_RUN_TTL_SECONDS } from "../../src/models/AgentRun.js";

describe("AgentRun trace fields", () => {
  it("keeps legacy rule-log rows valid with the new fields defaulted", async () => {
    const run = await AgentRun.create({ agentType: "SPAM", decisionSummary: "ok" });

    expect(run.kind).toBe("RULE_LOG");
    expect(run.steps).toEqual([]);
    expect(run.guardrailEvents).toEqual([]);
    expect(run.stopReason).toBeNull();
    expect(run.usage.modelCalls).toBe(0);
  });

  it("stores an LLM trace with steps, usage, stop reason and guardrail events", async () => {
    const run = await AgentRun.create({
      kind: "LLM_AGENT",
      agentType: "ESCALATION_TRIAGE",
      agentName: "escalation_triage",
      promptVersion: "triage-v1",
      steps: [
        { index: 0, kind: "MODEL", name: "gpt-4o-mini", latencyMs: 820, inputTokens: 900, outputTokens: 60 },
        { index: 1, kind: "TOOL", name: "get_case", outcome: "OK", latencyMs: 4 },
      ],
      usage: { inputTokens: 900, outputTokens: 60, modelCalls: 1 },
      stopReason: "FINAL",
      guardrailEvents: [{ rule: "tenant_scope", action: "BLOCKED_TOOL" }],
    });

    const saved = await AgentRun.findById(run._id).lean();
    expect(saved.kind).toBe("LLM_AGENT");
    expect(saved.steps).toHaveLength(2);
    expect(saved.usage.modelCalls).toBe(1);
    expect(saved.stopReason).toBe("FINAL");
    expect(saved.guardrailEvents[0].action).toBe("BLOCKED_TOOL");
  });

  it("rejects an unknown stop reason and an unknown step kind", async () => {
    await expect(
      AgentRun.create({ agentType: "X", stopReason: "MADE_UP" }),
    ).rejects.toThrow();

    await expect(
      AgentRun.create({ agentType: "X", steps: [{ index: 0, kind: "FREE_TEXT" }] }),
    ).rejects.toThrow();
  });

  it("expires runs 90 days after creation", async () => {
    const indexes = await AgentRun.collection.indexes();
    const ttl = indexes.find((index) => index.key?.createdAt === 1 && index.expireAfterSeconds !== undefined);

    expect(AGENT_RUN_TTL_SECONDS).toBe(90 * 24 * 60 * 60);
    expect(ttl?.expireAfterSeconds).toBe(AGENT_RUN_TTL_SECONDS);
  });
});
