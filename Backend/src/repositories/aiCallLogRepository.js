import AiCallLog from "../models/AiCallLog.js";

const rangeMatch = ({ from, to }) => ({ createdAt: { $gte: from, $lt: to } });

const countIf = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });

class AiCallLogRepository {
  async create(entry) {
    return await AiCallLog.create(entry);
  }

  // One pass over the range: totals, per-day cost and tokens, and per-prompt-version use.
  async aggregateUsage(range) {
    const [result] = await AiCallLog.aggregate([
      { $match: rangeMatch(range) },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                calls: { $sum: 1 },
                inputTokens: { $sum: { $ifNull: ["$inputTokens", 0] } },
                outputTokens: { $sum: { $ifNull: ["$outputTokens", 0] } },
                costUsd: { $sum: { $ifNull: ["$costUsd", 0] } },
                costedCalls: countIf({ $ne: ["$costUsd", null] }),
                fallbacks: countIf({ $ne: ["$fallbackReason", null] }),
              },
            },
          ],
          perDay: [
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
                calls: { $sum: 1 },
                inputTokens: { $sum: { $ifNull: ["$inputTokens", 0] } },
                outputTokens: { $sum: { $ifNull: ["$outputTokens", 0] } },
                costUsd: { $sum: { $ifNull: ["$costUsd", 0] } },
                costedCalls: countIf({ $ne: ["$costUsd", null] }),
              },
            },
            { $sort: { _id: 1 } },
          ],
          byPromptVersion: [
            {
              $group: {
                _id: "$promptVersion",
                calls: { $sum: 1 },
                inputTokens: { $sum: { $ifNull: ["$inputTokens", 0] } },
                outputTokens: { $sum: { $ifNull: ["$outputTokens", 0] } },
              },
            },
            { $sort: { calls: -1 } },
          ],
        },
      },
    ]);

    return {
      totals: result?.totals[0] ?? null,
      perDay: result?.perDay ?? [],
      byPromptVersion: result?.byPromptVersion ?? [],
    };
  }

  // Calls and fallbacks in a window, for the model-health fallback rate.
  async countCallsAndFallbacks(range) {
    const [calls, fallbacks] = await Promise.all([
      AiCallLog.countDocuments(rangeMatch(range)),
      AiCallLog.countDocuments({ ...rangeMatch(range), fallbackReason: { $ne: null } }),
    ]);

    return { calls, fallbacks };
  }

  async countLatencySamples(range) {
    return await AiCallLog.countDocuments({ ...rangeMatch(range), latencyMs: { $ne: null } });
  }

  // Latency at a zero-based position in ascending order. Used for nearest-rank percentiles.
  async findLatencyAtIndex(range, index) {
    const row = await AiCallLog.find({ ...rangeMatch(range), latencyMs: { $ne: null } })
      .sort({ latencyMs: 1 })
      .skip(index)
      .limit(1)
      .select("latencyMs")
      .lean();

    return row[0]?.latencyMs ?? null;
  }
}

export default new AiCallLogRepository();
