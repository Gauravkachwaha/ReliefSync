import SituationReport from "../models/SituationReport.js";
import { paginate } from "../utils/pagination.js";

const DUPLICATE_KEY = 11000;

class SituationReportRepository {
  async findByWindowStart(windowStart) {
    return await SituationReport.findOne({ windowStart }).lean();
  }

  async findById(id) {
    return await SituationReport.findById(id).lean();
  }

  // Idempotent: a second write for the same window returns the stored report with created false.
  async createIfAbsent(report) {
    const existing = await this.findByWindowStart(report.windowStart);
    if (existing) {
      return { report: existing, created: false };
    }

    try {
      const created = await SituationReport.create(report);
      return { report: created.toObject(), created: true };
    } catch (error) {
      if (error?.code === DUPLICATE_KEY) {
        return { report: await this.findByWindowStart(report.windowStart), created: false };
      }
      throw error;
    }
  }

  // Newest first. The list carries the headline only; the sections come from the detail read.
  async listPage({ page, limit }) {
    return await paginate(SituationReport, {}, {
      page,
      limit,
      sort: { windowStart: -1, _id: -1 },
      configure: (query) =>
        query.select("windowStart windowEnd status narrative.headline generatedAt").lean(),
    });
  }
}

export default new SituationReportRepository();
