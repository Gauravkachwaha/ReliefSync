import mongoose from "mongoose";

import Assignment from "../models/Assignment.js";
import Complaint from "../models/Complaint.js";
import NgoCaseOffer from "../models/NgoCaseOffer.js";
import NotificationLog from "../models/NotificationLog.js";
import { getOperationsConfig } from "../config/operationsConfig.js";
import { PERIODS } from "../validators/operations.js";

const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
// A complaint no longer needs people once it reaches one of these.
const CLOSED_STATUSES = ["RESOLVED", "CANCELLED", "REJECTED_AS_SPAM", "DUPLICATE", "BLOCKED"];
const OPEN_ASSIGNMENT_STATUSES = ["pending", "assigned", "travelling", "in_progress"];
const DAY_MS = 24 * 60 * 60 * 1000;

// Nearest-rank percentile of an ascending array.
export const percentile = (sorted, p) => {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
};

const toObjectId = (value) => (value ? new mongoose.Types.ObjectId(String(value)) : null);

class OperationsMetricsService {
  // ngoId null = the whole platform. Every aggregation starts with an indexed
  // $match so the work scales with the period, not the collection.
  async getMetrics({ ngoId = null, period = "7d", severity, now = Date.now() }) {
    const { assignmentOverdueHours, maxResponseSamples } = getOperationsConfig();
    const hours = PERIODS[period] ?? PERIODS["7d"];
    const since = new Date(now - hours * 60 * 60 * 1000);
    const ngo = toObjectId(ngoId);
    const ngoMatch = ngo ? { ngoId: ngo } : {};

    const [responseTimes, offersPerDay, unresolved, overdueAssignments, failedNotifications] = await Promise.all([
      NgoCaseOffer.aggregate([
        { $match: { ...ngoMatch, createdAt: { $gte: since }, respondedAt: { $ne: null } } },
        { $sort: { createdAt: -1 } },
        { $limit: maxResponseSamples },
        { $project: { ms: { $subtract: ["$respondedAt", "$createdAt"] } } },
      ]),
      NgoCaseOffer.aggregate([
        { $match: { ...ngoMatch, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Complaint.aggregate([
        {
          $match: {
            ...(ngo ? { acceptedNgoId: ngo } : {}),
            status: { $nin: CLOSED_STATUSES },
            ...(severity ? { severity } : {}),
          },
        },
        { $group: { _id: "$severity", count: { $sum: 1 } } },
      ]),
      Assignment.countDocuments({
        ...ngoMatch,
        status: { $in: OPEN_ASSIGNMENT_STATUSES },
        createdAt: { $lt: new Date(now - assignmentOverdueHours * 60 * 60 * 1000) },
      }),
      NotificationLog.countDocuments({ ...ngoMatch, status: "FAILED", createdAt: { $gte: since } }),
    ]);

    const sorted = responseTimes.map((row) => row.ms).filter((ms) => Number.isFinite(ms) && ms >= 0).sort((a, b) => a - b);
    const minutes = (ms) => (ms === null ? null : Math.round((ms / 60000) * 10) / 10);

    const unresolvedBySeverity = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
    for (const row of unresolved) {
      if (row._id in unresolvedBySeverity) unresolvedBySeverity[row._id] = row.count;
    }

    // One point per day in the period (at least 1), including empty days, for the sparkline.
    const days = Math.max(1, Math.round(hours / 24));
    const byDay = new Map(offersPerDay.map((row) => [row._id, row.count]));
    const series = Array.from({ length: days }, (_, i) => {
      const day = new Date(now - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10);
      return { day, offers: byDay.get(day) || 0 };
    });

    return {
      period,
      severity: severity || null,
      generatedAt: new Date(now).toISOString(),
      offerResponse: {
        responded: sorted.length,
        p50Minutes: minutes(percentile(sorted, 50)),
        p90Minutes: minutes(percentile(sorted, 90)),
      },
      unresolvedBySeverity,
      unresolvedTotal: Object.values(unresolvedBySeverity).reduce((a, b) => a + b, 0),
      overdueAssignments,
      overdueAfterHours: assignmentOverdueHours,
      failedNotifications,
      offersPerDay: series,
    };
  }
}

export { OperationsMetricsService };
export default new OperationsMetricsService();
