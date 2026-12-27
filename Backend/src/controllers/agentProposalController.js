import agentProposalRepository from "../repositories/agentProposalRepository.js";
import agentRunRepository from "../repositories/agentRunRepository.js";
import escalationRepository from "../repositories/escalationRepository.js";
import agentProposalService from "../services/agentProposalService.js";
import { getAgentConfig } from "../config/agentConfig.js";
import { enqueueEscalationTriage } from "../queues/reliefBackgroundQueue.js";
import { AppError, ERROR_CODES } from "../utils/AppError.js";

const toProposalView = (proposal, runsById) => {
  const run = runsById.get(String(proposal.agentRunId));

  return {
    id: String(proposal._id),
    action: proposal.action,
    targetId: proposal.targetId ? String(proposal.targetId) : null,
    severity: proposal.severity ?? null,
    rationale: proposal.rationale,
    citations: proposal.citations,
    confidence: proposal.confidence,
    status: proposal.status,
    expiresAt: proposal.expiresAt,
    actionOutcome: proposal.actionOutcome ?? null,
    actionReason: proposal.actionReason ?? null,
    reviewedAt: proposal.reviewedAt ?? null,
    reviewNote: proposal.reviewNote ?? "",
    createdAt: proposal.createdAt,
    trace: run
      ? {
          stopReason: run.stopReason,
          promptVersion: run.promptVersion,
          modelCalls: run.usage?.modelCalls ?? 0,
          steps: (run.steps || []).map((step) => ({
            index: step.index,
            kind: step.kind,
            name: step.name,
            outcome: step.outcome,
            latencyMs: step.latencyMs,
          })),
        }
      : null,
  };
};

export const listEscalationProposals = async (req, res) => {
  const { escalationId } = req.params;

  const proposals = await agentProposalRepository.findByEscalation(escalationId);
  const runs = await agentRunRepository.findByIds(proposals.map((proposal) => proposal.agentRunId));
  const runsById = new Map(runs.map((run) => [String(run._id), run]));

  res.json({
    success: true,
    data: {
      agentEnabled: getAgentConfig().triageEnabled,
      proposals: proposals.map((proposal) => toProposalView(proposal, runsById)),
    },
  });
};

// Manual re-run. Queued under its own job id so an earlier run for the same escalation does not block it.
export const runEscalationTriageNow = async (req, res) => {
  const { escalationId } = req.params;

  if (!getAgentConfig().triageEnabled) {
    throw new AppError(503, "The triage agent is disabled", { code: ERROR_CODES.DEPENDENCY_UNAVAILABLE });
  }

  const escalation = await escalationRepository.findByIdForTriage(escalationId);
  if (!escalation) {
    throw AppError.notFound("Escalation not found");
  }

  if (await agentProposalRepository.findPendingByEscalation(escalationId)) {
    throw AppError.conflict("This escalation already has a pending proposal");
  }

  try {
    await enqueueEscalationTriage({
      escalationId,
      jobId: `${escalationId}-manual-${Date.now()}`,
    });
  } catch {
    throw new AppError(503, "The triage job could not be queued", { code: ERROR_CODES.DEPENDENCY_UNAVAILABLE });
  }

  res.status(202).json({ success: true, data: { queued: true } });
};

export const decideEscalationProposal = async (req, res) => {
  const { escalationId, proposalId } = req.params;
  const { decision, note } = req.body;

  const proposal = await agentProposalRepository.findById(proposalId);
  if (!proposal || String(proposal.escalationId) !== escalationId) {
    throw AppError.notFound("Proposal not found");
  }

  const input = { proposalId, reviewerId: req.user.id, reviewNote: note ?? "" };
  const decided =
    decision === "APPROVE"
      ? await agentProposalService.approve(input)
      : await agentProposalService.reject(input);

  res.json({
    success: true,
    data: toProposalView(decided, new Map()),
  });
};
