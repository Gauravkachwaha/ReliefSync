// In-process metrics for the system-health view. They live in memory, so they
// reset on restart and are per API instance; durable numbers come from the
// database and queues.
const MAX_SAMPLES = 500;

const percentile = (sorted, p) =>
  sorted.length === 0 ? null : sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

class MetricsService {
  constructor() {
    this.reset();
  }

  reset() {
    this.aiCalls = []; // { at, durationMs, timedOut, failed }
    this.requests = []; // { at, status }
  }

  push(list, entry) {
    list.push(entry);
    if (list.length > MAX_SAMPLES) list.shift();
  }

  recordAiCall({ durationMs, timedOut = false, failed = false }) {
    this.push(this.aiCalls, { at: Date.now(), durationMs, timedOut, failed });
  }

  recordRequest(status) {
    this.push(this.requests, { at: Date.now(), status });
  }

  getAiStats() {
    const durations = this.aiCalls.map((call) => call.durationMs).sort((a, b) => a - b);

    return {
      samples: durations.length,
      p50Ms: percentile(durations, 50),
      p95Ms: percentile(durations, 95),
      timeouts: this.aiCalls.filter((call) => call.timedOut).length,
      failures: this.aiCalls.filter((call) => call.failed).length,
    };
  }

  getApiErrorRate(windowMs = 15 * 60 * 1000) {
    const since = Date.now() - windowMs;
    const recent = this.requests.filter((request) => request.at >= since);
    const errors = recent.filter((request) => request.status >= 500).length;

    return {
      windowMinutes: Math.round(windowMs / 60000),
      requests: recent.length,
      serverErrors: errors,
      rate: recent.length === 0 ? 0 : Number((errors / recent.length).toFixed(4)),
    };
  }
}

export default new MetricsService();
