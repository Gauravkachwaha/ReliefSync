import CommunityReport from "../models/CommunityReport.js";
import { paginate } from "../utils/pagination.js";

class CommunityReportRepository {
  async create(reportData) {
    return await CommunityReport.create(reportData);
  }

  async findPageByNgoId(ngoId, { page, limit }) {
    return paginate(CommunityReport, { ngoId }, { page, limit });
  }

  async findByNgoId(ngoId) {
    return await CommunityReport.find({ ngoId }).sort({ createdAt: -1 });
  }

  async findById(id, ngoId) {
    return await CommunityReport.findOne({ _id: id, ngoId });
  }
}

export default new CommunityReportRepository();
