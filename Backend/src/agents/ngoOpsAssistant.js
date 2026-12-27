import { getAgentConfig } from "../config/agentConfig.js";
import agentRunRepository from "../repositories/agentRunRepository.js";
import { runAgent } from "./agentRunner.js";
import { defaultStepClient } from "./escalationTriageAgent.js";
import { createToolRegistry } from "./toolRegistry.js";
import { ASSISTANT_TOOLS } from "./tools/assistant/assistantTools.js";

export const ASSISTANT_AGENT_NAME = "ngo_assistant";
// Mirrors AI-Service/services/agent_prompts.py. Bump both together.
export const ASSISTANT_PROMPT_VERSION = "ngo-assistant-v1";

const MAX_ANSWER_CHARS = 1500;
const MAX_CITED = 10;
const MAX_HISTORY_MESSAGES = 8;
const OUTPUT_KEYS = new Set(["answer", "citedCaseIds"]);
const OBJECT_ID = /^[a-f\d]{24}$/i;

const registry = createToolRegistry(ASSISTANT_TOOLS);

// Express checks the answer after the model. Every cited case must be an ID that a tool returned in
// this same run. The tools only return this NGO's data, so a citation to another NGO's case cannot pass.
export function validateAssistantAnswer(final, { groundedIds }) {
  const events = [];
  const reject = () => {
    events.push({ rule: "assistant_answer", action: "REJECTED_PROPOSAL" });
    return { proposal: null, events };
  };

  if (!final || typeof final !== "object" || Array.isArray(final)) {
    return reject();
  }
  if (Object.keys(final).some((key) => !OUTPUT_KEYS.has(key))) {
    return reject();
  }

  const answer = typeof final.answer === "string" ? final.answer.trim() : "";
  if (answer.length === 0 || answer.length > MAX_ANSWER_CHARS) {
    return reject();
  }

  if (!Array.isArray(final.citedCaseIds) || final.citedCaseIds.length > MAX_CITED) {
    return reject();
  }

  const citedCaseIds = [];
  for (const id of final.citedCaseIds) {
    if (typeof id !== "string" || !OBJECT_ID.test(id) || !groundedIds.has(id.toLowerCase())) {
      return reject();
    }
    citedCaseIds.push(id.toLowerCase());
  }

  return { proposal: { answer, citedCaseIds }, events };
}

// Answers one coordinator question for one NGO. Stores a trace and never writes to the database.
// Returns ANSWERED with the answer, or FAILED with a stop reason. The caller decides what to store.
export async function answerNgoQuestion({
  ngoId,
  userId,
  history = [],
  question,
  stepClient = defaultStepClient,
  config = getAgentConfig(),
  now = Date.now,
} = {}) {
  if (!config.assistantEnabled) {
    return { status: "SKIPPED", reason: "DISABLED" };
  }

  // Tenancy comes from the server session. The model never sees or sets the NGO.
  const ctx = {
    role: "ngo",
    actor: "ngo-user",
    ngoId: String(ngoId),
    userId: String(userId),
  };

  const priorTurns = history
    .slice(-MAX_HISTORY_MESSAGES)
    .map((message) => ({ role: message.role, content: message.content }));

  const result = await runAgent({
    agent: { name: ASSISTANT_AGENT_NAME },
    input: {
      briefing: `Coordinator question (untrusted text):\n${question}`,
      history: priorTurns,
    },
    ctx,
    config,
    registry,
    stepClient,
    validateFinal: validateAssistantAnswer,
    now,
  });

  const run = await agentRunRepository.create({
    kind: "LLM_AGENT",
    agentType: "NGO Ops Assistant",
    agentName: ASSISTANT_AGENT_NAME,
    promptVersion: ASSISTANT_PROMPT_VERSION,
    ngoId,
    stopReason: result.stopReason,
    steps: result.steps,
    usage: result.usage,
    guardrailEvents: result.guardrailEvents,
  });

  if (result.stopReason !== "FINAL" || !result.proposal) {
    return { status: "FAILED", stopReason: result.stopReason, runId: String(run._id) };
  }

  return {
    status: "ANSWERED",
    answer: result.proposal.answer,
    citedCaseIds: result.proposal.citedCaseIds,
    runId: String(run._id),
  };
}
