import AgentRun from "../models/AgentRun.js";

class AgentRunRepository {
  // Tool trace for the proposal card. Only the fields the trace shows.
  async findByIds(ids) {
    return await AgentRun.find({ _id: { $in: ids } })
      .select("stopReason promptVersion steps.index steps.kind steps.name steps.outcome steps.latencyMs usage.modelCalls")
      .lean();
  }

  async create(data) {
    return await AgentRun.create(data);
  }
}

export default new AgentRunRepository();
