import aiCallLogRepository from "../repositories/aiCallLogRepository.js";
import complaintRepository from "../repositories/complaintRepository.js";
import labelEventRepository from "../repositories/labelEventRepository.js";
import modelHealthSnapshotRepository from "../repositories/modelHealthSnapshotRepository.js";
import { getModelHealthConfig } from "../config/modelHealthConfig.js";
import notificationService from "./notificationService.js";
import {
  countBy,
  disagreementRate,
  findBreaches,
  mean,
  populationStabilityIndex,
  rate,
} from "./modelHealthMetrics.js";

const DAY_MS = 24 * 60 * 60 * 1000;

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

  // The daily job. It covers the previous complete UTC day and alerts the super admin
  // when a threshold is crossed. Running it twice is safe: the snapshot and the alert
  // each have one key per window.
  async runDailyCheck({ now = new Date() } = {}) {
    const config = getModelHealthConfig();

    if (!config.enabled) {
      return { skipped: true };
    }

    const windowEnd = new Date(Math.floor(now.getTime() / DAY_MS) * DAY_MS);
    const windowStart = new Date(windowEnd.getTime() - DAY_MS);

    const { snapshot, created } = await this.computeSnapshot({
      windowStart,
      windowEnd,
      sampleCap: config.sampleCap,
    });

    const breaches = findBreaches(snapshot, config.thresholds, config.minSamples);

    if (breaches.length > 0) {
      await notificationService.createAndQueueNotification({
        idempotencyKey: `model-health-${snapshot.windowKey}`,
        type: "MODEL_DRIFT_ALERT",
        recipientType: "SUPER_ADMIN",
        channel: "CONSOLE",
        subject: `Model health alert for ${snapshot.windowKey}`,
        message: breaches.map((b) => `${b.metric} is ${b.value}, above ${b.threshold}`).join("; "),
        payload: { windowKey: snapshot.windowKey, breaches },
      });
    }

    return { windowKey: snapshot.windowKey, created, alerted: breaches.length > 0, breaches };
  }

  // Recent windows for the dashboard, with the thresholds they are judged against.
  async listRecent(limit) {
    const config = getModelHealthConfig();
    const snapshots = await modelHealthSnapshotRepository.listRecent(limit);

    return {
      snapshots,
      thresholds: config.thresholds,
      minSamples: config.minSamples,
    };
  }
}

export default new ModelHealthService();
