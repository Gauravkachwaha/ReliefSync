import aiCallLogRepository from "../repositories/aiCallLogRepository.js";

// Nearest-rank percentile: the smallest value with at least p% of samples at or below it.
export const nearestRankIndex = (sampleCount, percentile) =>
  Math.ceil((percentile / 100) * sampleCount) - 1;

const round = (value, digits) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

// Cost is only known for rows where prices were configured, so an all-unknown
// day reports null instead of a misleading zero.
const costOrNull = (costUsd, costedCalls) => (costedCalls > 0 ? round(costUsd, 8) : null);

class AiMetricsService {
  async getLatencyPercentiles(range) {
    const samples = await aiCallLogRepository.countLatencySamples(range);

    if (samples === 0) {
      return { p50Ms: null, p95Ms: null, samples: 0 };
    }

    const [p50Ms, p95Ms] = await Promise.all([
      aiCallLogRepository.findLatencyAtIndex(range, nearestRankIndex(samples, 50)),
      aiCallLogRepository.findLatencyAtIndex(range, nearestRankIndex(samples, 95)),
    ]);

    return { p50Ms, p95Ms, samples };
  }

  async getSummary(range) {
    const [usage, latency] = await Promise.all([
      aiCallLogRepository.aggregateUsage(range),
      this.getLatencyPercentiles(range),
    ]);

    const totals = usage.totals ?? {
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      costedCalls: 0,
      fallbacks: 0,
    };

    return {
      range: { from: range.from.toISOString(), to: range.to.toISOString() },
      totals: {
        calls: totals.calls,
        inputTokens: totals.inputTokens,
        outputTokens: totals.outputTokens,
        costUsd: costOrNull(totals.costUsd, totals.costedCalls),
        costedCalls: totals.costedCalls,
        fallbacks: totals.fallbacks,
        fallbackRate: totals.calls > 0 ? round(totals.fallbacks / totals.calls, 4) : null,
      },
      latency,
      costPerDay: usage.perDay.map((day) => ({
        date: day._id,
        calls: day.calls,
        inputTokens: day.inputTokens,
        outputTokens: day.outputTokens,
        costUsd: costOrNull(day.costUsd, day.costedCalls),
      })),
      byPromptVersion: usage.byPromptVersion.map((version) => ({
        // Rule-based, local-model and fallback calls have no prompt version.
        promptVersion: version._id,
        calls: version.calls,
        inputTokens: version.inputTokens,
        outputTokens: version.outputTokens,
      })),
    };
  }
}

export default new AiMetricsService();
