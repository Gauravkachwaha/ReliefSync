import { reportWindowFor } from "../agents/sitrepAgent.js";
import { getAgentConfig } from "../config/agentConfig.js";
import { enqueueSituationReport } from "../queues/reliefBackgroundQueue.js";
import situationReportRepository from "../repositories/situationReportRepository.js";
import { AppError, ERROR_CODES } from "../utils/AppError.js";

export const listSituationReports = async (req, res) => {
  const { page, limit } = req.validatedQuery;
  const { items, pagination } = await situationReportRepository.listPage({ page, limit });

  res.json({
    success: true,
    count: items.length,
    data: items,
    pagination,
  });
};

export const getSituationReport = async (req, res) => {
  const report = await situationReportRepository.findById(req.params.id);
  if (!report) {
    throw AppError.notFound("Situation report not found");
  }

  res.json({ success: true, data: report });
};

// Generates the report for the last complete UTC day. A report that already exists is returned as is.
// Otherwise the job is queued under the window's id, and the daily job uses the same id.
export const generateSituationReportNow = async (req, res) => {
  if (!getAgentConfig().sitrepEnabled) {
    throw new AppError(503, "The situation report agent is disabled", { code: ERROR_CODES.DEPENDENCY_UNAVAILABLE });
  }

  const { windowStart } = reportWindowFor(Date.now());

  const existing = await situationReportRepository.findByWindowStart(windowStart);
  if (existing) {
    return res.json({ success: true, status: "EXISTS", data: existing });
  }

  try {
    await enqueueSituationReport({ windowStart });
  } catch {
    throw new AppError(503, "The situation report job could not be queued", { code: ERROR_CODES.DEPENDENCY_UNAVAILABLE });
  }

  res.status(202).json({
    success: true,
    status: "QUEUED",
    data: { windowStart },
  });
};
