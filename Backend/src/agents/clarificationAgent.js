import { getAgentConfig } from "../config/agentConfig.js";
import agentRunRepository from "../repositories/agentRunRepository.js";
import complaintRepository from "../repositories/complaintRepository.js";
import { runAgent } from "./agentRunner.js";
import { defaultStepClient } from "./escalationTriageAgent.js";
import { createToolRegistry } from "./toolRegistry.js";
import { CLARIFICATION_TOOLS } from "./tools/clarification/clarificationTools.js";

export const CLARIFICATION_AGENT_NAME = "clarification";
// Mirrors AI-Service/services/agent_prompts.py. Bump both together.
export const CLARIFICATION_PROMPT_VERSION = "clarification-v1";

export const CLARIFICATION_LANGUAGES = ["en", "hi", "hinglish"];
const MAX_QUESTIONS = 3;
const MAX_QUESTION_LENGTH = 200;
const MAX_BRIEFING_CHARS = 1000;
const FALLBACK_TEMPLATE = ["Please provide more specific details."];
const OUTPUT_KEYS = new Set(["language", "questions"]);

const clarificationRegistry = createToolRegistry(CLARIFICATION_TOOLS);

// The citizen-facing answer is advisory text. Express re-checks it whatever the model returned:
// only the two known keys, a known language, and 1 to 3 short questions. Any extra key, such as a
// status, makes the whole answer a refusal.
export function validateClarificationOutput(final) {
  const events = [];
  const reject = () => {
    events.push({ rule: "clarification_schema", action: "REJECTED_PROPOSAL" });
    return { proposal: null, events };
  };

  if (!final || typeof final !== "object" || Array.isArray(final)) {
    return reject();
  }
  if (Object.keys(final).some((key) => !OUTPUT_KEYS.has(key))) {
    return reject();
  }
  if (!CLARIFICATION_LANGUAGES.includes(final.language)) {
    return reject();
  }
  if (!Array.isArray(final.questions) || final.questions.length < 1 || final.questions.length > MAX_QUESTIONS) {
    return reject();
  }

  const questions = final.questions.map((question) => (typeof question === "string" ? question.trim() : ""));
  if (questions.some((question) => question.length === 0 || question.length > MAX_QUESTION_LENGTH)) {
    return reject();
  }

  return { proposal: { language: final.language, questions }, events };
}

// Extraction questions are the fallback, then the static template. Language stays null for both.
function fallbackQuestions(complaint) {
  const extracted = complaint.aiExtractedData?.clarificationQuestions;
  if (Array.isArray(extracted) && extracted.length > 0) {
    return extracted
      .filter((question) => typeof question === "string" && question.trim().length > 0)
      .map((question) => question.trim().slice(0, MAX_QUESTION_LENGTH))
      .slice(0, MAX_QUESTIONS);
  }
  return FALLBACK_TEMPLATE;
}

// Runs the clarification agent for one open round and stores its questions on the complaint.
// It never changes status. A failed run stores the fallback, so the citizen always has questions.
// The write only lands while the same round is still open, so a late run cannot overwrite a newer one.
export async function runClarificationAgent({
  complaintId,
  round,
  stepClient = defaultStepClient,
  config = getAgentConfig(),
  now = Date.now,
} = {}) {
  if (!config.clarificationEnabled) {
    return { status: "SKIPPED", reason: "DISABLED" };
  }

  const complaint = await complaintRepository.findById(complaintId);
  if (!complaint) {
    return { status: "SKIPPED", reason: "NOT_FOUND" };
  }
  if (complaint.status !== "NEEDS_CLARIFICATION") {
    return { status: "SKIPPED", reason: "NOT_AWAITING" };
  }
  if ((complaint.clarificationCount ?? 0) !== round) {
    return { status: "SKIPPED", reason: "ROUND_CHANGED" };
  }

  // The public context carries no tenant or role from the citizen. Tools see only the complaint ID.
  const ctx = {
    role: "public",
    actor: "system:clarification",
    complaintId: String(complaint._id),
  };

  const result = await runAgent({
    agent: { name: CLARIFICATION_AGENT_NAME },
    input: {
      briefing:
        `Citizen report (untrusted text):\n${String(complaint.originalText ?? "").slice(0, MAX_BRIEFING_CHARS)}\n` +
        "Check which details are missing with the tools before writing questions.",
    },
    ctx,
    config,
    registry: clarificationRegistry,
    stepClient,
    validateFinal: validateClarificationOutput,
    now,
  });

  const run = await agentRunRepository.create({
    kind: "LLM_AGENT",
    agentType: "Clarification Agent",
    agentName: CLARIFICATION_AGENT_NAME,
    promptVersion: CLARIFICATION_PROMPT_VERSION,
    complaintId: complaint._id,
    stopReason: result.stopReason,
    steps: result.steps,
    usage: result.usage,
    guardrailEvents: result.guardrailEvents,
  });

  const usedAgent = result.stopReason === "FINAL" && result.proposal;
  const questions = usedAgent ? result.proposal.questions : fallbackQuestions(complaint);
  const language = usedAgent ? result.proposal.language : null;

  const saved = await complaintRepository.saveClarificationQuestions({
    id: complaint._id,
    round,
    questions,
    language,
  });

  if (!saved) {
    return { status: "SKIPPED", reason: "ROUND_CHANGED", runId: String(run._id) };
  }

  return {
    status: usedAgent ? "STORED" : "FALLBACK",
    stopReason: result.stopReason,
    runId: String(run._id),
  };
}
