import Escalation from "../models/Escalation.js";

class EscalationRepository {
  // Read-only projection for agent tools. Only the fields a triage decision needs.
  async findByIdForTriage(id) {
    return await Escalation.findById(id)
      .select("complaintId reason priority status createdAt")
      .lean();
  }

  // Open escalations counted by priority. Only the priority and the count leave the database.
  async countOpenByPriority() {
    return await Escalation.aggregate([
      { $match: { status: "OPEN" } },
      { $group: { _id: "$priority", count: { $sum: 1 } } },
    ]);
  }

  async countOpenedBetween({ from, to }) {
    return await Escalation.countDocuments({ createdAt: { $gte: from, $lt: to } });
  }
}

export default new EscalationRepository();
