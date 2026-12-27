import { applyTriageAction } from "../agents/actions/triageActions.js";
import agentProposalRepository from "../repositories/agentProposalRepository.js";
import ngoRepository from "../repositories/ngoRepository.js";
import { AppError } from "../utils/AppError.js";

const ROUTING_ACTIONS = new Set(["ASSIGN_NGO"]);

class AgentProposalService {
  // Re-checks routing targets at approval time, because an NGO can lose VERIFIED status after the run.
  async verifyNgo(ngoId) {
    const ngo = await ngoRepository.findById(ngoId);
    return ngo?.verificationStatus === "VERIFIED";
  }

  async approve({ proposalId, reviewerId, reviewNote = "", now = new Date() }) {
    const proposal = await agentProposalRepository.findById(proposalId);
    if (!proposal) {
      throw AppError.notFound("Proposal not found");
    }

    if (ROUTING_ACTIONS.has(proposal.action) && proposal.targetId) {
      const verified = await this.verifyNgo(String(proposal.targetId));
      if (!verified) {
        throw AppError.conflict("The target NGO is no longer VERIFIED");
      }
    }

    const decided = await this.decide(proposalId, "APPROVED", { reviewerId, reviewNote, now });

    // The decision is recorded before anything changes. The action runs only after approval,
    // and its outcome is stored on the proposal.
    const outcome = await applyTriageAction(decided, { reviewerId, now });
    return agentProposalRepository.recordActionOutcome(proposalId, outcome);
  }

  async reject({ proposalId, reviewerId, reviewNote = "", now = new Date() }) {
    return this.decide(proposalId, "REJECTED", { reviewerId, reviewNote, now });
  }

  async decide(proposalId, status, { reviewerId, reviewNote, now }) {
    const decided = await agentProposalRepository.decideIfPending(proposalId, status, {
      reviewerId,
      reviewNote,
      now,
    });

    if (!decided) {
      throw AppError.conflict("Proposal is no longer pending");
    }

    return decided;
  }
}

export default new AgentProposalService();
