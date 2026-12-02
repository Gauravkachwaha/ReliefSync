export function getEventsConfig() {
  const heartbeat = Number.parseInt(process.env.EVENTS_HEARTBEAT_MS, 10);

  return {
    // Heartbeats keep proxies from closing an idle stream. 25 s by default.
    heartbeatMs: Number.isInteger(heartbeat) && heartbeat >= 50 ? Math.min(heartbeat, 120000) : 25000,
    // Redis pub/sub carries events from workers and other API instances to the
    // instance holding the browser's connection. Off in tests, on elsewhere.
    redisFanout: String(process.env.EVENTS_REDIS_ENABLED ?? (process.env.NODE_ENV === "test" ? "false" : "true")).toLowerCase() === "true",
    channel: `${(process.env.BACKEND_REDIS_KEY_PREFIX || "reliefsync:backend:v1").replace(/:+$/, "")}:events`,
  };
}
