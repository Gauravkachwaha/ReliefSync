import { getAgentConfig } from "../config/agentConfig.js";
import agentRunRepository from "../repositories/agentRunRepository.js";
import situationReportRepository from "../repositories/situationReportRepository.js";
import { runAgent } from "./agentRunner.js";
import { defaultStepClient } from "./escalationTriageAgent.js";
import { createToolRegistry } from "./toolRegistry.js";
import { SITREP_TOOLS } from "./tools/sitrep/sitrepTools.js";

export const SITREP_AGENT_NAME = "situation_report";
// Mirrors AI-Service/services/agent_prompts.py. Bump both together.
export const SITREP_PROMPT_VERSION = "sitrep-v1";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SECTIONS = 6;
const MAX_SECTION_METRICS = 10;
const MAX_FOCUS = 5;
const OUTPUT_KEYS = new Set(["headline", "sections", "focus"]);
const SECTION_KEYS = new Set(["title", "body", "metricKeys"]);

const registry = createToolRegistry(SITREP_TOOLS);

// A figure in the text is the failure this agent exists to prevent, so digits and spelled-out English
// numbers are refused. The numbers belong in metricKeys, which the UI renders from the stored metrics.
// Hindi number words are not checked: the report is written for English-speaking super admins.
const SPELLED_NUMBER =
  /\b(zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|percent)\b/i;
const hasDigit = (text) => /\d/.test(text) || SPELLED_NUMBER.test(text);

function isText(value, max) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= max && !hasDigit(value);
}

// Checks the narrative after the model. Every metric key must be one a tool returned in this run.
// Any digit in the text, any other key, or any unknown field refuses the whole report.
export function validateSituationNarrative(final, { metricKeys }) {
  const events = [];
  const reject = () => {
    events.push({ rule: "sitrep_narrative", action: "REJECTED_PROPOSAL" });
    return { proposal: null, events };
  };

  if (!final || typeof final !== "object" || Array.isArray(final)) {
    return reject();
  }
  if (Object.keys(final).some((key) => !OUTPUT_KEYS.has(key))) {
    return reject();
  }
  if (!isText(final.headline, 200)) {
    return reject();
  }

  if (!Array.isArray(final.sections) || final.sections.length < 1 || final.sections.length > MAX_SECTIONS) {
    return reject();
  }
  const sections = [];
  for (const section of final.sections) {
    if (!section || typeof section !== "object" || Array.isArray(section)) {
      return reject();
    }
    if (Object.keys(section).some((key) => !SECTION_KEYS.has(key))) {
      return reject();
    }
    if (!isText(section.title, 120) || !isText(section.body, 600)) {
      return reject();
    }
    if (!Array.isArray(section.metricKeys) || section.metricKeys.length > MAX_SECTION_METRICS) {
      return reject();
    }
    if (section.metricKeys.some((key) => typeof key !== "string" || !metricKeys.has(key))) {
      return reject();
    }
    sections.push({
      title: section.title.trim(),
      body: section.body.trim(),
      metricKeys: [...section.metricKeys],
    });
  }

  if (!Array.isArray(final.focus) || final.focus.length > MAX_FOCUS) {
    return reject();
  }
  if (final.focus.some((item) => !isText(item, 200))) {
    return reject();
  }

  return {
    proposal: {
      headline: final.headline.trim(),
      sections,
      focus: final.focus.map((item) => item.trim()),
    },
    events,
  };
}

// The report covers one whole UTC day. Windows start at UTC midnight.
export function reportWindowFor(now) {
  const end = Math.floor(now / DAY_MS) * DAY_MS;
  return { windowStart: new Date(end - DAY_MS), windowEnd: new Date(end) };
}

export function reportWindowFromStart(windowStart) {
  const start = new Date(windowStart).getTime();
  return { windowStart: new Date(start), windowEnd: new Date(start + DAY_MS) };
}

// Writes the report for one UTC day. Numbers are collected from the tools. The model writes only the
// narrative. A second run for the same window returns the existing report and stores nothing new.
export async function generateSituationReport({
  now = Date.now(),
  windowStart = null,
  stepClient = defaultStepClient,
  config = getAgentConfig(),
} = {}) {
  if (!config.sitrepEnabled) {
    return { status: "SKIPPED", reason: "DISABLED" };
  }

  const { windowStart: start, windowEnd } = windowStart ? reportWindowFromStart(windowStart) : reportWindowFor(now);

  const existing = await situationReportRepository.findByWindowStart(start);
  if (existing) {
    return { status: "EXISTS", reportId: String(existing._id) };
  }

  // The window and the clock come from the server, never from the model.
  const ctx = {
    role: "super_admin",
    actor: "system:sitrep",
    windowStart: start,
    windowEnd,
    now,
  };

  // Every metric the tools return is kept, so the narrative can only name keys that were read.
  const metrics = new Map();
  const recordingRegistry = {
    definitionsFor: (role) => registry.definitionsFor(role),
    async execute(call) {
      const outcome = await registry.execute(call);
      if (outcome.ok) {
        const parsed = JSON.parse(outcome.content);
        for (const [key, value] of Object.entries(parsed.metrics ?? {})) {
          metrics.set(key, value);
        }
      }
      return outcome;
    },
  };

  const result = await runAgent({
    agent: { name: SITREP_AGENT_NAME },
    input: {
      briefing: "Read the numbers for this report window with the tools, then write the report.",
    },
    ctx,
    config,
    registry: recordingRegistry,
    stepClient,
    validateFinal: (final) => validateSituationNarrative(final, { metricKeys: new Set(metrics.keys()) }),
    now: Date.now,
  });

  // A refused narrative is recorded as INVALID_OUTPUT, the same as an invalid model answer.
  const stopReason = result.stopReason === "GUARDRAIL" ? "INVALID_OUTPUT" : result.stopReason;

  const run = await agentRunRepository.create({
    kind: "LLM_AGENT",
    agentType: "Situation Report Agent",
    agentName: SITREP_AGENT_NAME,
    promptVersion: SITREP_PROMPT_VERSION,
    stopReason,
    steps: result.steps,
    usage: result.usage,
    guardrailEvents: result.guardrailEvents,
  });

  if (!result.proposal) {
    return { status: "FAILED", stopReason, runId: String(run._id) };
  }

  const { report, created } = await situationReportRepository.createIfAbsent({
    windowStart: start,
    windowEnd,
    status: "READY",
    metrics: Object.fromEntries(metrics),
    narrative: result.proposal,
    runId: run._id,
    stopReason,
    generatedAt: new Date(now),
  });

  return {
    status: created ? "CREATED" : "EXISTS",
    reportId: String(report._id),
    runId: String(run._id),
  };
}
