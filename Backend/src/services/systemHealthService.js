import NotificationLog from "../models/NotificationLog.js";
import { getNotificationRequeueConfig } from "../config/notificationRequeueConfig.js";
import { getEscalationQueue } from "../queues/escalationQueue.js";
import { getReliefBackgroundQueue } from "../queues/reliefBackgroundQueue.js";
import metricsService from "./metricsService.js";

const QUEUE_DELAY_ALERT_MS = 5 * 60 * 1000;
const ERROR_RATE_ALERT = 0.05;

class SystemHealthService {
  constructor({ getQueues } = {}) {
    this.getQueues = getQueues || (() => [
      ["background", getReliefBackgroundQueue],
      ["escalation", getEscalationQueue],
    ]);
  }

  async describeQueue(name, getQueue) {
    try {
      const queue = getQueue();
      const [counts, waiting, failed] = await Promise.all([
        queue.getJobCounts("waiting", "active", "delayed", "failed"),
        queue.getWaiting(0, 0),
        queue.getFailed(0, 4),
      ]);
      const oldest = waiting[0]?.timestamp;

      return {
        name,
        available: true,
        counts,
        oldestWaitingAgeMs: oldest ? Math.max(0, Date.now() - oldest) : 0,
        recentFailed: failed.map((job) => ({
          id: job.id,
          name: job.name,
          failedReason: String(job.failedReason || "").slice(0, 200),
          attemptsMade: job.attemptsMade,
        })),
      };
    } catch (error) {
      // Redis down or BullMQ disabled: report it rather than failing the page.
      return { name, available: false, error: String(error.message || error).slice(0, 200) };
    }
  }

  async countStuckNotifications() {
    const { graceMs } = getNotificationRequeueConfig();

    return NotificationLog.countDocuments({
      status: "QUEUED",
      createdAt: { $lt: new Date(Date.now() - graceMs) },
    });
  }

  async getSystemHealth() {
    const queues = await Promise.all(this.getQueues().map(([name, getQueue]) => this.describeQueue(name, getQueue)));
    const stuckNotifications = await this.countStuckNotifications();
    const ai = metricsService.getAiStats();
    const api = metricsService.getApiErrorRate();

    const stalled = [];

    for (const queue of queues) {
      if (!queue.available) stalled.push(`Queue "${queue.name}" is unavailable: ${queue.error}`);
      else {
        if (queue.oldestWaitingAgeMs > QUEUE_DELAY_ALERT_MS) {
          stalled.push(`Queue "${queue.name}" has a job waiting ${Math.round(queue.oldestWaitingAgeMs / 60000)} min; is its worker running?`);
        }
        if (queue.counts.failed > 0) stalled.push(`Queue "${queue.name}" has ${queue.counts.failed} failed job(s).`);
      }
    }
    if (stuckNotifications > 0) stalled.push(`${stuckNotifications} notification(s) are stuck in QUEUED past the grace period.`);
    if (ai.timeouts > 0) stalled.push(`The AI service timed out ${ai.timeouts} time(s) since this API instance started.`);
    if (api.requests >= 20 && api.rate > ERROR_RATE_ALERT) {
      stalled.push(`${Math.round(api.rate * 100)}% of API requests failed with 5xx in the last ${api.windowMinutes} minutes.`);
    }

    return { generatedAt: new Date().toISOString(), queues, stuckNotifications, ai, api, stalled };
  }
}

export { SystemHealthService };
export default new SystemHealthService();
