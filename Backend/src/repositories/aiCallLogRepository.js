import AiCallLog from "../models/AiCallLog.js";

class AiCallLogRepository {
  async create(entry) {
    return await AiCallLog.create(entry);
  }
}

export default new AiCallLogRepository();
