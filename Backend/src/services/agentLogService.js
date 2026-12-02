import AgentRun from "../models/AgentRun.js";
import { logger } from "../utils/logger.js";

class AgentLogService {
  async logRun({
    complaintId,
    agentType,
    toolCalls = [],
    decisionSummary = "",
    retrievedDocumentIds = [],
    status = "SUCCESS",
  }) {
    try {
      const run = await AgentRun.create({
        complaintId,
        agentType,
        toolCalls,
        decisionSummary,
        retrievedDocumentIds,
        status,
      });
      return run;
    } catch (err) {
      logger.error({ err: err.message }, `❌ Logging AgentRun failed for type ${agentType}`);
      return null;
    }
  }

  async getRecentLogs(limit = 50) {
    try {
      return await AgentRun.find()
        .populate("complaintId", "complaintId originalText status")
        .sort({ createdAt: -1 })
        .limit(limit);
    } catch (err) {
      logger.error({ err: err.message }, "❌ Fetching AgentRun logs failed");
      return [];
    }
  }
}

export default new AgentLogService();
