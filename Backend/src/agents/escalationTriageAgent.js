import { getAgentConfig } from "../config/agentConfig.js";
import agentProposalRepository from "../repositories/agentProposalRepository.js";
import agentRunRepository from "../repositories/agentRunRepository.js";
import complaintRepository from "../repositories/complaintRepository.js";
import escalationRepository from "../repositories/escalationRepository.js";
import ngoRepository from "../repositories/ngoRepository.js";
import aiService from "../services/aiService.js";
import { runAgent } from "./agentRunner.js";
import { createToolRegistry } from "./toolRegistry.js";
import { TRIAGE_TOOLS } from "./tools/triage/triageTools.js";

export const TRIAGE_AGENT_NAME = "escalation_triage";
// Mirrors AI-Service/services/agent_prompts.py. Bump both together.
export const TRIAGE_PROMPT_VERSION = "triage-v2";

const PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000;
const triageRegistry = createToolRegistry(TRIAGE_TOOLS);

// The runner asks for a step with { agent, messages, tools }. The AI service takes the agent name.
export function defaultStepClient({ agent, messages, tools }) {
  return aiService.agentStep({ agent: agent.name, messages, tools });
}

async function verifyNgo(ngoId) {
  const ngo = await ngoRepository.findById(ngoId);
  return ngo?.verificationStatus === "VERIFIED";
}

// Runs the triage agent for one escalation and stores the run and at most one pending proposal.
// Never changes the escalation or the complaint. Returns a status for the caller and tests.
export async function runEscalationTriage({
  escalationId,
  stepClient = defaultStepClient,
  config = getAgentConfig(),
  now = Date.now,
} = {}) {
  if (!config.triageEnabled) {
    return { status: "SKIPPED", reason: "DISABLED" };
  }

  const escalation = await escalationRepository.findByIdForTriage(escalationId);
  if (!escalation) {
    return { status: "SKIPPED", reason: "NOT_FOUND" };
  }

  const complaint = await complaintRepository.findById(escalation.complaintId);
  if (!complaint) {
    return { status: "SKIPPED", reason: "NOT_FOUND" };
  }

  // Tenancy and case scope come from the server, never from the model.
  const ctx = {
    role: "super_admin",
    actor: "system:triage",
    escalationId: String(escalation._id),
    complaintId: String(complaint._id),
    currentSeverity: complaint.severity ?? null,
  };

  const result = await runAgent({
    agent: { name: TRIAGE_AGENT_NAME },
    input: {
      briefing: `Escalation reason: ${escalation.reason}. Priority: ${escalation.priority}. Read the case with the tools before proposing.`,
    },
    ctx,
    config,
    registry: triageRegistry,
    stepClient,
    verifyNgo,
    now,
  });

  const run = await agentRunRepository.create({
    kind: "LLM_AGENT",
    agentType: "Escalation Triage Agent",
    agentName: TRIAGE_AGENT_NAME,
    promptVersion: TRIAGE_PROMPT_VERSION,
    complaintId: complaint._id,
    stopReason: result.stopReason,
    steps: result.steps,
    usage: result.usage,
    guardrailEvents: result.guardrailEvents,
  });

  if (!result.proposal) {
    return { status: "NO_PROPOSAL", stopReason: result.stopReason, runId: String(run._id) };
  }

  const { action, targetId, severity, rationale, citations, confidence } = result.proposal;
  const proposal = await agentProposalRepository.createIfNoPending({
    agentRunId: run._id,
    agentName: TRIAGE_AGENT_NAME,
    escalationId: escalation._id,
    complaintId: complaint._id,
    action,
    targetId,
    severity,
    rationale,
    citations,
    confidence,
    expiresAt: new Date(now() + PROPOSAL_TTL_MS),
  });

  if (!proposal) {
    return { status: "ALREADY_PENDING", runId: String(run._id) };
  }

  return { status: "PROPOSED", proposalId: String(proposal._id), runId: String(run._id) };
}
