import Escalation from "../models/Escalation.js";

class EscalationRepository {
  // Read-only projection for agent tools. Only the fields a triage decision needs.
  async findByIdForTriage(id) {
    return await Escalation.findById(id)
      .select("complaintId reason priority status createdAt")
      .lean();
  }
}

export default new EscalationRepository();
