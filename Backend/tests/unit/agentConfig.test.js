import { afterEach, describe, expect, it } from "vitest";

import { getAgentConfig } from "../../src/config/agentConfig.js";

const KEYS = [
  "AGENTS_ENABLED",
  "AGENT_TRIAGE_ENABLED",
  "AGENT_MAX_STEPS",
  "AGENT_MAX_TOOL_CALLS",
  "AGENT_TIMEOUT_MS",
  "AGENT_MAX_TOKENS_PER_RUN",
];

describe("agent config", () => {
  const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  function clearEnv() {
    for (const key of KEYS) delete process.env[key];
  }

  it("is fully off by default with conservative bounds", () => {
    clearEnv();

    expect(getAgentConfig()).toEqual({
      enabled: false,
      triageEnabled: false,
      clarificationEnabled: false,
      assistantEnabled: false,
      assistantRateLimitPerMinute: 10,
      sitrepEnabled: false,
      sitrepCron: "15 0 * * *",
      maxSteps: 6,
      maxToolCalls: 10,
      timeoutMs: 30000,
      maxTokensPerRun: 20000,
    });
  });

  it("keeps triage off unless the master switch is also on", () => {
    clearEnv();
    process.env.AGENT_TRIAGE_ENABLED = "true";

    expect(getAgentConfig().triageEnabled).toBe(false);

    process.env.AGENTS_ENABLED = "true";
    expect(getAgentConfig().triageEnabled).toBe(true);
  });

  it("caps step, tool and timeout settings at their maximums", () => {
    clearEnv();
    process.env.AGENT_MAX_STEPS = "500";
    process.env.AGENT_MAX_TOOL_CALLS = "500";
    process.env.AGENT_TIMEOUT_MS = "999999999";

    const config = getAgentConfig();

    expect(config.maxSteps).toBe(10);
    expect(config.maxToolCalls).toBe(20);
    expect(config.timeoutMs).toBe(120000);
  });

  it("falls back to defaults for zero, negative or non-numeric values", () => {
    clearEnv();
    process.env.AGENT_MAX_STEPS = "0";
    process.env.AGENT_MAX_TOOL_CALLS = "-3";
    process.env.AGENT_TIMEOUT_MS = "soon";

    const config = getAgentConfig();

    expect(config.maxSteps).toBe(6);
    expect(config.maxToolCalls).toBe(10);
    expect(config.timeoutMs).toBe(30000);
  });
});
