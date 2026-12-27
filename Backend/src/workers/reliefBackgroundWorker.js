import "../config/bootstrapWorker.js";

import { Worker } from "bullmq";

import {
  closeBullMqConnection,
  createBullMqWorkerConnection,
  getBullMqConfig,
} from "../config/bullmqConfig.js";

import { closeReliefBackgroundQueue } from "../queues/reliefBackgroundQueue.js";

import { ensureRecurringBackgroundJobs } from "../schedulers/recurringBackgroundJobs.js";

import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
} from "../config/workerDatabase.js";

import modelHealthService from "../services/modelHealthService.js";
import ngoOfferExpiryService from "../services/ngoOfferExpiryService.js";
import notificationService from "../services/notificationService.js";
import { logger } from "../utils/logger.js";
import { withJobLogging } from "../utils/jobLogging.js";
import { createWorkerShutdown } from "../utils/gracefulShutdown.js";
import eventBus from "../services/eventBus.js";
import { runEscalationTriage } from "../agents/escalationTriageAgent.js";
import { runClarificationAgent } from "../agents/clarificationAgent.js";
import { generateSituationReport } from "../agents/sitrepAgent.js";

let worker = null;
let workerConnection = null;

async function processBackgroundJob(job) {

  if (job.name === "system.health-check") {
    await job.updateProgress(50);

    const result = {
      success: true,
      workerProcessedAt: new Date().toISOString(),
      requestedAt: job.data.requestedAt,
      requestedBy: job.data.requestedBy,
    };

    await job.updateProgress(100);

    return result;
  }

  if (job.name === "ngo-offers.expire-sweep") {
    await job.updateProgress(10);

    const result = await ngoOfferExpiryService.expirePendingOffers();

    await job.updateProgress(100);

    return result;
  }

  if (job.name === "notifications.deliver") {
    await job.updateProgress(10);

    const result = await notificationService.deliverNotification(
      job.data.notificationId,
    );

    await job.updateProgress(100);

    return result;
  }

  if (job.name === "model-health.daily-check") {
    await job.updateProgress(10);

    const result = await modelHealthService.runDailyCheck();

    await job.updateProgress(100);

    return result;
  }

  if (job.name === "notifications.requeue-stuck") {
    await job.updateProgress(10);

    const result = await notificationService.requeueStuckNotifications();

    await job.updateProgress(100);

    return result;
  }

  if (job.name === "escalation.triage") {
    return await runEscalationTriage({ escalationId: job.data.escalationId });
  }

  if (job.name === "sitrep.daily" || job.name === "sitrep.generate") {
    const result = await generateSituationReport({ windowStart: job.data.windowStart ?? null });

    // A failed run throws, so BullMQ retries it. Nothing is stored for a failed run.
    if (result.status === "FAILED") {
      throw new Error(`Situation report did not complete: ${result.stopReason}`);
    }

    return result;
  }

  if (job.name === "clarification.generate") {
    return await runClarificationAgent({
      complaintId: job.data.complaintId,
      round: job.data.round,
    });
  }

  throw new Error(`Unsupported background job type: ${job.name}`);
}

async function startWorker() {
  const config = getBullMqConfig();
  // Offer expiries and escalations raised here should reach live browsers via the API instances.
  eventBus.enableRelay();

  if (!config.enabled) {
    throw new Error("BullMQ is disabled. Set BULLMQ_ENABLED=true.");
  }

  await connectWorkerDatabase();

  workerConnection = createBullMqWorkerConnection();

  worker = new Worker(config.queueName, withJobLogging("background", processBackgroundJob), {
    connection: workerConnection,
    prefix: config.prefix,
    concurrency: config.workerConcurrency,
  });

  
  worker.on("failed", (job, error) => {
    logger.error({ jobId: job?.id, jobName: job?.name, attemptsMade: job?.attemptsMade, err: error.message }, "job exhausted or failed");
  });

  worker.on("error", (error) => {
    logger.error(`⚠️ BullMQ worker error: ${error.message}`);
  });

  await worker.waitUntilReady();

  await ensureRecurringBackgroundJobs();

  logger.info(`🚀 ReliefSync background worker is running ` +
      `(queue=${config.queueName}, concurrency=${config.workerConcurrency})`);
}

// Close the BullMQ worker first so it finishes its active job.
const shutdown = createWorkerShutdown({
  name: "background",
  timeoutMs: Number(process.env.SHUTDOWN_TIMEOUT_MS) || 30000,
  steps: [
    async () => {
      if (worker) {
        await worker.close();
      }
    },
    closeReliefBackgroundQueue,
    () => closeBullMqConnection(workerConnection),
    disconnectWorkerDatabase,
  ],
});

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

startWorker().catch(async (error) => {
  logger.error(`❌ Could not start background worker: ${error.message}`);

  await closeReliefBackgroundQueue();
  await closeBullMqConnection(workerConnection);
  await disconnectWorkerDatabase();

  process.exit(1);
});
