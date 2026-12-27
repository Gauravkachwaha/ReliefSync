import AgentRun from "../models/AgentRun.js";

class AgentRunRepository {
  async create(data) {
    return await AgentRun.create(data);
  }
}

export default new AgentRunRepository();
