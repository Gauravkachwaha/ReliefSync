import { getAgentConfig } from "../config/agentConfig.js";
import { getBullMqConfig } from "../config/bullmqConfig.js";
import { getNgoOfferExpiryConfig } from "../config/ngoOfferExpiryConfig.js";
import { getModelHealthConfig } from "../config/modelHealthConfig.js";
import { getNotificationRequeueConfig } from "../config/notificationRequeueConfig.js";
import { getReliefBackgroundQueue } from "../queues/reliefBackgroundQueue.js";
import { logger } from "../utils/logger.js";

export async function ensureRecurringBackgroundJobs() {
  const queue = getReliefBackgroundQueue();

  const bullMqConfig = getBullMqConfig();
  const offerExpiryConfig = getNgoOfferExpiryConfig();
  const notificationRequeueConfig = getNotificationRequeueConfig();

  if (typeof queue.upsertJobScheduler !== "function") {
    throw new Error(
      "BullMQ version does not support Job Schedulers. Run: npm install bullmq@latest",
    );
  }

  const defaultJobOpts = {
    attempts: bullMqConfig.jobAttempts,

    backoff: {
      type: "exponential",
      delay: bullMqConfig.backoffDelayMs,
    },

    removeOnComplete: {
      age: 60 * 60 * 24,
      count: 1000,
    },

    removeOnFail: {
      age: 60 * 60 * 24 * 7,
      count: 1000,
    },
  };

  await queue.upsertJobScheduler(
    "ngo-offer-expiry-sweep-v1",
    {
      every: offerExpiryConfig.sweepIntervalMs,
    },
    {
      name: "ngo-offers.expire-sweep",

      data: {
        requestedBy: "recurring-scheduler",
      },

      opts: defaultJobOpts,
    },
  );

  logger.info(`⏰ NGO offer expiry scheduler active ` +
      `(every ${offerExpiryConfig.sweepIntervalMs}ms)`);

  const modelHealthConfig = getModelHealthConfig();

  if (modelHealthConfig.enabled) {
    await queue.upsertJobScheduler(
      "model-health-check-v1",
      {
        every: modelHealthConfig.sweepIntervalMs,
      },
      {
        name: "model-health.daily-check",

        data: {
          requestedBy: "recurring-scheduler",
        },

        opts: defaultJobOpts,
      },
    );

    logger.info(`⏰ Model health check active (every ${modelHealthConfig.sweepIntervalMs}ms)`);
  }

  const agentConfig = getAgentConfig();

  if (agentConfig.sitrepEnabled) {
    // Runs at the configured UTC time. The report for the previous UTC day is written once.
    await queue.upsertJobScheduler(
      "situation-report-daily-v1",
      {
        pattern: agentConfig.sitrepCron,
        tz: "UTC",
      },
      {
        name: "sitrep.daily",

        data: {
          requestedBy: "recurring-scheduler",
        },

        opts: defaultJobOpts,
      },
    );

    logger.info(`⏰ Situation report scheduler active (cron ${agentConfig.sitrepCron} UTC)`);
  }

  await queue.upsertJobScheduler(
    "notification-requeue-sweep-v1",
    {
      every: notificationRequeueConfig.sweepIntervalMs,
    },
    {
      name: "notifications.requeue-stuck",

      data: {
        requestedBy: "recurring-scheduler",
      },

      opts: defaultJobOpts,
    },
  );

  logger.info(`⏰ Notification requeue scheduler active ` +
      `(every ${notificationRequeueConfig.sweepIntervalMs}ms)`);
}
