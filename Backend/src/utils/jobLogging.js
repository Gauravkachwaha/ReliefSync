import { logger as defaultLogger } from "./logger.js";

// Wraps a BullMQ processor so every run logs one structured line with the job
// id, name, attempt and duration, and failures keep the same fields.
export const withJobLogging = (queue, processor, log = defaultLogger) =>
  async (job) => {
    const jobLog = log.child({
      queue,
      jobId: job.id,
      jobName: job.name,
      attempt: (job.attemptsMade ?? 0) + 1,
    });
    const startedAt = Date.now();

    jobLog.info("job started");

    try {
      const result = await processor(job);
      jobLog.info({ durationMs: Date.now() - startedAt }, "job finished");
      return result;
    } catch (error) {
      jobLog.error({ err: error, durationMs: Date.now() - startedAt }, "job failed");
      throw error;
    }
  };
