// Dependency-free load test for the public paths: complaint submission,
// guest tracking and the health probe.
//
//   BASE_URL=http://localhost:5000 CONCURRENCY=20 REQUESTS=500 node scripts/loadTest.js
//
// The API must run with PUBLIC_SUBMIT_RATE_LIMIT_MAX and PUBLIC_TRACKING_RATE_LIMIT_MAX
// raised, otherwise the per-IP limiters answer 429 almost immediately.
// Use a throwaway database: every submission creates a real complaint.
import { performance } from "node:perf_hooks";

const BASE_URL = (process.env.BASE_URL || "http://localhost:5000").replace(/\/$/, "");
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY) || 20);
const REQUESTS = Math.max(1, Number(process.env.REQUESTS) || 500);

const percentile = (sorted, p) => {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};

// Runs `total` calls of fn(i) with at most CONCURRENCY in flight.
async function run(name, total, fn) {
  const durations = [];
  const statuses = new Map();
  let next = 0;
  const started = performance.now();

  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= total) return;

      const t0 = performance.now();
      let status;
      try {
        status = await fn(i);
      } catch {
        status = "network-error";
      }
      durations.push(performance.now() - t0);
      statuses.set(status, (statuses.get(status) || 0) + 1);
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, worker));

  const seconds = (performance.now() - started) / 1000;
  const sorted = durations.sort((a, b) => a - b);
  const ok = [...statuses].filter(([s]) => typeof s === "number" && s < 400).reduce((n, [, c]) => n + c, 0);

  return {
    scenario: name,
    requests: total,
    concurrency: Math.min(CONCURRENCY, total),
    rps: Number((total / seconds).toFixed(1)),
    successPct: Number(((ok / total) * 100).toFixed(1)),
    p50ms: Math.round(percentile(sorted, 50)),
    p95ms: Math.round(percentile(sorted, 95)),
    p99ms: Math.round(percentile(sorted, 99)),
    statuses: Object.fromEntries(statuses),
  };
}

const runId = Date.now().toString(36);
const submitted = [];

const submit = async (i) => {
  const res = await fetch(`${BASE_URL}/api/public/complaints`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // Unique text per request so the duplicate detector does not collapse them.
    body: JSON.stringify({
      text: `Load test ${runId}-${i}: family needs drinking water and food near the river bank, road is flooded.`,
      locationHint: `Load test ward ${i % 50}`,
    }),
  });
  const body = await res.json().catch(() => null);
  const data = body?.data;
  const token = data?.trackingToken || data?.token;
  if (res.status === 201 && data?.complaintId && token) {
    submitted.push({ complaintId: data.complaintId, token });
  }
  return res.status;
};

const track = async (i) => {
  const target = submitted[i % submitted.length];
  const res = await fetch(`${BASE_URL}/api/public/complaints/${encodeURIComponent(target.complaintId)}`, {
    headers: { "x-tracking-token": target.token },
  });
  await res.arrayBuffer();
  return res.status;
};

const health = async () => {
  const res = await fetch(`${BASE_URL}/api/health/ready`);
  await res.arrayBuffer();
  return res.status;
};

const results = [];
results.push(await run("health-ready", REQUESTS, health));
results.push(await run("submit-complaint", REQUESTS, submit));

if (submitted.length > 0) {
  results.push(await run("track-complaint", REQUESTS, track));
} else {
  console.error("No complaint was created, so tracking was skipped. Check the status counts above.");
}

console.table(results.map(({ statuses, ...row }) => row));
for (const r of results) console.log(`${r.scenario} statuses:`, JSON.stringify(r.statuses));

if (results.some((r) => r.successPct < 99)) {
  process.exitCode = 1;
}
