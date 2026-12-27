import AgentProposal from "../models/AgentProposal.js";

class AgentProposalRepository {
  async findById(id) {
    return await AgentProposal.findById(id);
  }

  // Returns null when the escalation already has a pending proposal (the partial unique index).
  async createIfNoPending(data) {
    try {
      return await AgentProposal.create(data);
    } catch (error) {
      if (error?.code === 11000) {
        return null;
      }
      throw error;
    }
  }

  async findByEscalation(escalationId, limit = 20) {
    return await AgentProposal.find({ escalationId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  }

  async findPendingByEscalation(escalationId) {
    return await AgentProposal.findOne({ escalationId, status: "PENDING" }).lean();
  }

  // Records what happened when an approved proposal was applied, for the audit trail.
  async recordActionOutcome(id, { applied, reason }) {
    return await AgentProposal.findByIdAndUpdate(
      id,
      { $set: { actionOutcome: applied ? "APPLIED" : "NOT_APPLIED", actionReason: reason } },
      { returnDocument: "after" },
    );
  }

  // Conditional transition: only a PENDING proposal that has not expired can be decided.
  async decideIfPending(id, status, { reviewerId, reviewNote, now }) {
    return await AgentProposal.findOneAndUpdate(
      { _id: id, status: "PENDING", expiresAt: { $gt: now } },
      { $set: { status, reviewedBy: reviewerId, reviewedAt: now, reviewNote } },
      { new: true },
    );
  }
}

export default new AgentProposalRepository();
