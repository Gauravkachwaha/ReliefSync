// Single source for severity and status presentation. Severity is always shown
// as colour + text label + icon, never colour alone.

export const SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

export const SEVERITY = {
  CRITICAL: { tone: "critical", label: "Critical", rank: 0 },
  HIGH: { tone: "high", label: "High", rank: 1 },
  MEDIUM: { tone: "medium", label: "Medium", rank: 2 },
  LOW: { tone: "low", label: "Low", rank: 3 },
};

export const normalizeSeverity = (value) => {
  const key = String(value || "").toUpperCase();
  return SEVERITY[key] ? key : null;
};

/** Sort comparator: most severe first, unknown last. */
export const bySeverity = (a, b) => (SEVERITY[normalizeSeverity(a)]?.rank ?? 99) - (SEVERITY[normalizeSeverity(b)]?.rank ?? 99);

/** Maps a severity to the table-row rail tone. */
export const railTone = (severity) => SEVERITY[normalizeSeverity(severity)]?.tone;

const CRITICAL_STATUS = ["BLOCKED", "REJECTED", "EXPIRED", "CANCELLED", "REJECTED_AS_SPAM", "SUSPENDED", "FAILED"];
const HIGH_STATUS = ["PENDING", "REVIEW_REQUIRED", "NEEDS_CLARIFICATION", "DUPLICATE", "BUSY", "OPEN", "ON_ASSIGNMENT"];
const SUCCESS_STATUS = ["SUCCESS", "ACCEPTED", "NGO_ACCEPTED", "FULLY_ASSIGNED", "RESOLVED", "AVAILABLE", "COMPLETED", "VERIFIED", "SENT", "DELIVERED"];
const LOW_STATUS = ["OFF_DUTY", "OFFLINE", "CLOSED", "SUBMITTED"];

/** Tone for any workflow status string. Unknown statuses read as neutral "medium" info. */
export const toneForStatus = (status) => {
  const raw = String(status || "").toUpperCase();
  if (SEVERITY[raw]) return SEVERITY[raw].tone;
  if (CRITICAL_STATUS.includes(raw)) return "critical";
  if (HIGH_STATUS.includes(raw)) return "high";
  if (SUCCESS_STATUS.includes(raw)) return "success";
  if (LOW_STATUS.includes(raw)) return "low";
  return "medium";
};

export const humanizeStatus = (status) =>
  String(status || "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());
