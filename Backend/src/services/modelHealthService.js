import aiCallLogRepository from "../repositories/aiCallLogRepository.js";
import complaintRepository from "../repositories/complaintRepository.js";
import labelEventRepository from "../repositories/labelEventRepository.js";
import modelHealthSnapshotRepository from "../repositories/modelHealthSnapshotRepository.js";
import {
  countBy,
  disagreementRate,
  mean,
  populationStabilityIndex,
  rate,
} from "./modelHealthMetrics.js";

const DEFAULT_SAMPLE_CAP = 5000;

class ModelHealthService {
  // "The window" is a UTC day, so the key is the start date.
  windowKeyFor(windowStart) {
    return windowStart.toISOString().slice(0, 10);
  }

  // Computes and stores drift figures for one window. Reads only: it never changes a complaint.
  //
  // The rule-side label is the extraction category (rule-based, or the LLM when OpenAI
  // answered). The model side is the shadow classifier's label, which is the only shadow
  // prediction stored, so LLM and zero-shot are not compared separately.
  async computeSnapshot({ windowStart, windowEnd, sampleCap = DEFAULT_SAMPLE_CAP }) {
    const range = { from: windowStart, to: windowEnd };

    const [scored, fallback, corrections, previous] = await Promise.all([
      complaintRepository.findScoredForHealth(range, sampleCap),
      aiCallLogRepository.countCallsAndFallbacks(range),
      labelEventRepository.countCorrectionsBetween(range),
      modelHealthSnapshotRepository.findLatestBefore(windowStart),
    ]);

    const categoryDistribution = countBy(scored, (c) => c.category);
    const severityDistribution = countBy(scored, (c) => c.severity);

    const snapshot = {
      windowKey: this.windowKeyFor(windowStart),
      windowStart,
      windowEnd,
      sampleCount: scored.length,
      sampleCapped: scored.length >= sampleCap,

      categoryDistribution,
      severityDistribution,

      meanCategoryConfidence: mean(scored.map((c) => c.mlCategoryConfidence)),
      meanSeverityConfidence: mean(scored.map((c) => c.mlSeverityConfidence)),

      ruleMlCategoryDisagreementRate: disagreementRate(
        scored.map((c) => ({ ruleLabel: c.aiExtractedData?.category, mlLabel: c.mlPredictedCategory })),
      ),
      ruleMlSeverityDisagreementRate: disagreementRate(
        scored.map((c) => ({ ruleLabel: c.aiExtractedData?.severity, mlLabel: c.mlPredictedSeverity })),
      ),

      aiCalls: fallback.calls,
      fallbackRate: rate(fallback.fallbacks, fallback.calls),
      correctionRate: rate(corrections, scored.length),

      psiCategory: previous ? populationStabilityIndex(previous.categoryDistribution, categoryDistribution) : null,
      psiSeverity: previous ? populationStabilityIndex(previous.severityDistribution, severityDistribution) : null,
      previousWindowKey: previous?.windowKey ?? null,
    };

    return await modelHealthSnapshotRepository.createIfAbsent(snapshot);
  }
}

export default new ModelHealthService();
