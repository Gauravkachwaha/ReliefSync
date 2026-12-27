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
