import { logger } from "./logger.js";

// Builds a one-shot shutdown handler: stop accepting connections, let in-flight
// requests finish, run the cleanup steps, then exit. A timer forces the exit
// if draining hangs, so the platform never has to SIGKILL us mid-write.
export function createShutdown({
  server,
  cleanups = [],
  timeoutMs = 10000,
  exit = (code) => process.exit(code),
  log = logger,
}) {
  let started = false;

  return async function shutdown(signal) {
    if (started) return;
    started = true;

    log.info({ signal }, "Shutdown signal received, draining");

    const forceTimer = setTimeout(() => {
      log.error({ timeoutMs }, "Shutdown timed out, forcing exit");
      exit(1);
    }, timeoutMs);
    forceTimer.unref?.();

    let code = 0;

    try {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        // Idle keep-alive sockets would otherwise hold close() open.
        server.closeIdleConnections?.();
      });

      for (const cleanup of cleanups) {
        await cleanup();
      }

      log.info("Shutdown complete");
    } catch (error) {
      log.error({ err: error.message }, "Shutdown failed");
      code = 1;
    }

    clearTimeout(forceTimer);
    exit(code);
  };
}
