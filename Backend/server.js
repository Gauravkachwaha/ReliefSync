// The bootstrap loads .env and validates it before any other module is imported.
import "./src/config/bootstrapApi.js";
import mongoose from "mongoose";
import { createApp } from "./src/app.js";
import connectDB from "./src/config/db.js";
import { closeEscalationQueue } from "./src/queues/escalationQueue.js";
import { closeReliefBackgroundQueue } from "./src/queues/reliefBackgroundQueue.js";
import eventBus from "./src/services/eventBus.js";
import { createShutdown } from "./src/utils/gracefulShutdown.js";
import { logger } from "./src/utils/logger.js";

const app = createApp();

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    // Relay live events over Redis (best effort) now that this is a long-running process.
    eventBus.enableRelay();

    const server = app.listen(PORT, () => {
      logger.info(`🚀 ReliefSync AI Backend running on http://localhost:${PORT}`);
    });

    const shutdown = createShutdown({
      server,
      timeoutMs: Number(process.env.SHUTDOWN_TIMEOUT_MS) || 10000,
      cleanups: [closeReliefBackgroundQueue, closeEscalationQueue, () => mongoose.disconnect()],
    });

    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    logger.error({ err: error.message }, "❌ Server failed to start");
    process.exit(1);
  }
};

startServer();
