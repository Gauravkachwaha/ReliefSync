// Tuning for the operations dashboards. Bounded so a bad value cannot turn a
// dashboard request into an unbounded scan.
const positiveInt = (name, fallback, max) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value >= 1 ? Math.min(value, max) : fallback;
};

export function getOperationsConfig() {
  return {
    // An assignment still open after this many hours counts as overdue.
    assignmentOverdueHours: positiveInt("DASHBOARD_ASSIGNMENT_OVERDUE_HOURS", 24, 24 * 14),
    // Response-time percentiles are computed from at most this many offers.
    maxResponseSamples: positiveInt("DASHBOARD_MAX_RESPONSE_SAMPLES", 5000, 50000),
  };
}
