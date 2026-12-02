import "dotenv/config";

import { Worker } from "bullmq";

import {
  closeBullMqConnection,
  createBullMqWorkerConnection,
  getBullMqConfig,
} from "../config/bullmqConfig.js";

import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
} from "../config/workerDatabase.js";

import escalationService from "../services/escalationService.js";

import {
  closeEscalationQueue,
  ensureEscalationScheduler,
  getEscalationQueueName,
} from "../queues/escalationQueue.js";
import { logger } from "../utils/logger.js";

let worker = null;
let workerConnection = null;
let isShuttingDown = false;

async function processEscalationJob(job) {
  logger.info(`🛠 Processing escalation job: ${job.name} (id=${job.id})`);

  if (job.name === "complaints.escalation-sweep") {
    await job.updateProgress(10);

    const result = await escalationService.runSweep();

    await job.updateProgress(100);

    return result;
  }

  throw new Error(`Unsupported escalation job type: ${job.name}`);
}

async function startWorker() {
  const config = getBullMqConfig();

  if (!config.enabled) {
    throw new Error("BullMQ is disabled. Set BULLMQ_ENABLED=true.");
  }

  await connectWorkerDatabase();

  workerConnection = createBullMqWorkerConnection();

  worker = new Worker(getEscalationQueueName(), processEscalationJob, {
    connection: workerConnection,
    prefix: config.prefix,
    concurrency: 1,
  });

  worker.on("completed", (job, result) => {
    logger.info({ detail: result }, `✅ Escalation job completed: ${job.name} (id=${job.id})`);
  });

  worker.on("failed", (job, error) => {
    logger.error(`❌ Escalation job failed: ${job?.name || "unknown"} ` +
        `(id=${job?.id || "unknown"}) — ${error.message}`);
  });

  worker.on("error", (error) => {
    logger.error(`⚠️ Escalation worker error: ${error.message}`);
  });

  await worker.waitUntilReady();

  await ensureEscalationScheduler();

  logger.info(`🚀 ReliefSync escalation worker is running ` +
      `(queue=${getEscalationQueueName()})`);
}

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  logger.info(`\n🛑 ${signal} received. Closing escalation worker...`);

  try {
    if (worker) {
      await worker.close();
    }

    await closeEscalationQueue();
    await closeBullMqConnection(workerConnection);
    await disconnectWorkerDatabase();

    logger.info("✅ Escalation worker stopped safely.");

    process.exit(0);
  } catch (error) {
    logger.error(`❌ Escalation worker shutdown failed: ${error.message}`);

    process.exit(1);
  }
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

startWorker().catch(async (error) => {
  logger.error(`❌ Could not start escalation worker: ${error.message}`);

  await closeEscalationQueue();
  await closeBullMqConnection(workerConnection);
  await disconnectWorkerDatabase();

  process.exit(1);
});
