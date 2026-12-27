function getPositiveIntegerEnv(name, defaultValue, maxValue) {
  const value = Number.parseInt(process.env[name], 10);

  if (!Number.isInteger(value) || value < 1) {
    return defaultValue;
  }

  return Math.min(value, maxValue);
}

function getFlagEnv(name, defaultValue) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === "") {
    return defaultValue;
  }

  return ["1", "true", "yes", "on"].includes(raw.trim().toLowerCase());
}

// Agents are off by default. A failed or disabled agent leaves the deterministic flow unchanged.
export function getAgentConfig() {
  const enabled = getFlagEnv("AGENTS_ENABLED", false);

  return {
    enabled,
    triageEnabled: enabled && getFlagEnv("AGENT_TRIAGE_ENABLED", false),
    clarificationEnabled: enabled && getFlagEnv("AGENT_CLARIFICATION_ENABLED", false),
    assistantEnabled: enabled && getFlagEnv("AGENT_ASSISTANT_ENABLED", false),
    sitrepEnabled: enabled && getFlagEnv("AGENT_SITREP_ENABLED", false),
    // Daily report time in UTC. Defaults to 00:15, after the previous UTC day has closed.
    sitrepCron: process.env.SITREP_CRON?.trim() || "15 0 * * *",
    assistantRateLimitPerMinute: getPositiveIntegerEnv("AGENT_ASSISTANT_RATE_PER_MINUTE", 10, 60),

    // Each step is one model call. Steps and tool calls are bounded per run.
    maxSteps: getPositiveIntegerEnv("AGENT_MAX_STEPS", 6, 10),
    maxToolCalls: getPositiveIntegerEnv("AGENT_MAX_TOOL_CALLS", 10, 20),
    timeoutMs: getPositiveIntegerEnv("AGENT_TIMEOUT_MS", 30000, 120000),
    maxTokensPerRun: getPositiveIntegerEnv("AGENT_MAX_TOKENS_PER_RUN", 20000, 200000),
  };
}
