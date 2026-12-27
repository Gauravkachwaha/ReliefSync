import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  generateSituationReport,
  reportWindowFor,
  validateSituationNarrative,
} from "../../src/agents/sitrepAgent.js";
import AgentRun from "../../src/models/AgentRun.js";
import SituationReport from "../../src/models/SituationReport.js";
import { createScriptedAgentClient } from "../support/fakes.js";

const ENV_KEYS = ["AGENTS_ENABLED", "AGENT_SITREP_ENABLED"];
const NOW = Date.UTC(2026, 11, 28, 10, 30);
let savedEnv;

const READ_ALL_TOOLS = {
  type: "tool_calls",
  toolCalls: [
    { id: "c1", name: "get_status_counts", arguments: "{}" },
    { id: "c2", name: "get_stuck_cases", arguments: "{}" },
    { id: "c3", name: "get_hotspots", arguments: "{}" },
    { id: "c4", name: "get_escalation_summary", arguments: "{}" },
    { id: "c5", name: "get_ai_health", arguments: "{}" },
  ],
};

const narrative = (overrides = {}) => ({
  type: "final",
  final: {
    headline: "A steady day for relief cases",
    sections: [
      { title: "Intake", body: "Fewer new cases than usual.", metricKeys: ["complaints.received"] },
      { title: "Backlog", body: "Some cases are waiting for a reply.", metricKeys: ["stuck.total"] },
    ],
    focus: ["Check the cases waiting for clarification."],
    ...overrides,
  },
});

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  process.env.AGENTS_ENABLED = "true";
  process.env.AGENT_SITREP_ENABLED = "true";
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

describe("situation report agent", () => {
  it("stores the narrative and the metrics the tools returned", async () => {
    const result = await generateSituationReport({
      now: NOW,
      stepClient: createScriptedAgentClient([READ_ALL_TOOLS, narrative()]),
    });

    expect(result.status).toBe("CREATED");

    const report = await SituationReport.findById(result.reportId).lean();
    expect(report.windowStart).toEqual(new Date(Date.UTC(2026, 11, 27)));
    expect(report.narrative.headline).toBe("A steady day for relief cases");
    expect(report.narrative.sections[0].metricKeys).toEqual(["complaints.received"]);
    expect(report.metrics).toHaveProperty("complaints.received");
    expect(report.metrics).toHaveProperty("stuck.total");
    expect(report.metrics).toHaveProperty("ai.calls");

    const trace = await AgentRun.findById(report.runId).lean();
    expect(trace).toMatchObject({ kind: "LLM_AGENT", agentName: "situation_report", promptVersion: "sitrep-v1", stopReason: "FINAL" });
  });

  it("stores one report per window, however many times it runs", async () => {
    const first = await generateSituationReport({
      now: NOW,
      stepClient: createScriptedAgentClient([READ_ALL_TOOLS, narrative()]),
    });
    const second = await generateSituationReport({
      now: NOW,
      stepClient: createScriptedAgentClient([READ_ALL_TOOLS, narrative()]),
    });

    expect(first.status).toBe("CREATED");
    expect(second).toEqual({ status: "EXISTS", reportId: first.reportId });
    expect(await SituationReport.countDocuments({ windowStart: new Date(Date.UTC(2026, 11, 27)) })).toBe(1);
  });

  it("refuses a narrative that names a metric key no tool returned", async () => {
    const result = await generateSituationReport({
      now: Date.UTC(2026, 10, 1, 9),
      stepClient: createScriptedAgentClient([
        READ_ALL_TOOLS,
        narrative({
          sections: [{ title: "Made up", body: "Invented.", metricKeys: ["complaints.invented"] }],
        }),
      ]),
    });

    expect(result).toMatchObject({ status: "FAILED", stopReason: "INVALID_OUTPUT" });
    expect(await SituationReport.countDocuments({ windowStart: new Date(Date.UTC(2026, 9, 31)) })).toBe(0);
  });

  it("refuses a narrative that writes a figure into the text", async () => {
    const result = await generateSituationReport({
      now: Date.UTC(2026, 9, 5, 9),
      stepClient: createScriptedAgentClient([
        READ_ALL_TOOLS,
        narrative({
          headline: "12 new cases",
          sections: [{ title: "Intake", body: "Intake was high.", metricKeys: ["complaints.received"] }],
        }),
      ]),
    });

    expect(result).toMatchObject({ status: "FAILED", stopReason: "INVALID_OUTPUT" });
  });

  it("refuses a narrative that spells a figure out in words", async () => {
    const result = await generateSituationReport({
      now: Date.UTC(2026, 9, 6, 9),
      stepClient: createScriptedAgentClient([
        READ_ALL_TOOLS,
        narrative({
          headline: "Twelve new cases",
          sections: [{ title: "Intake", body: "Intake was high.", metricKeys: ["complaints.received"] }],
        }),
      ]),
    });

    expect(result).toMatchObject({ status: "FAILED", stopReason: "INVALID_OUTPUT" });
  });

  it("does nothing when the report flag is off", async () => {
    process.env.AGENT_SITREP_ENABLED = "false";

    const result = await generateSituationReport({
      now: Date.UTC(2026, 8, 1, 9),
      stepClient: createScriptedAgentClient([READ_ALL_TOOLS, narrative()]),
    });

    expect(result).toEqual({ status: "SKIPPED", reason: "DISABLED" });
    expect(await SituationReport.countDocuments({})).toBe(0);
  });

  it("stores nothing when the model fails, so the next run can try again", async () => {
    const day = Date.UTC(2026, 7, 2, 9);

    const failed = await generateSituationReport({
      now: day,
      stepClient: createScriptedAgentClient([new Error("upstream unavailable")]),
    });
    const retried = await generateSituationReport({
      now: day,
      stepClient: createScriptedAgentClient([READ_ALL_TOOLS, narrative()]),
    });

    expect(failed).toMatchObject({ status: "FAILED", stopReason: "ERROR" });
    expect(retried.status).toBe("CREATED");
  });
});

describe("situation report validation and windows", () => {
  const metricKeys = new Set(["complaints.received"]);

  it("accepts a narrative that uses only returned keys and no digits", () => {
    const verdict = validateSituationNarrative(narrative().final, { metricKeys: new Set(["complaints.received", "stuck.total"]) });

    expect(verdict.proposal).toBeTruthy();
  });

  it("refuses unknown fields, empty text and too many sections", () => {
    expect(validateSituationNarrative({ ...narrative().final, status: "RESOLVED" }, { metricKeys }).proposal).toBeNull();
    expect(validateSituationNarrative({ ...narrative().final, headline: "   " }, { metricKeys }).proposal).toBeNull();
    const sections = Array.from({ length: 7 }, () => ({ title: "T", body: "B", metricKeys: [] }));
    expect(validateSituationNarrative({ ...narrative().final, sections }, { metricKeys }).proposal).toBeNull();
  });

  it("covers the previous UTC day, starting at midnight", () => {
    expect(reportWindowFor(Date.UTC(2026, 11, 28, 0, 0))).toEqual({
      windowStart: new Date(Date.UTC(2026, 11, 27)),
      windowEnd: new Date(Date.UTC(2026, 11, 28)),
    });
  });
});
