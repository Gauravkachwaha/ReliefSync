import { z } from "zod";

import { paginationQuery } from "../utils/pagination.js";
import { idParams, objectId } from "./common.js";
import { allowedCategories, allowedSeverities } from "../services/complaintClassificationPolicyService.js";

const upperEnum = (values, message) =>
  z
    .string({ error: message })
    .transform((value) => value.trim().toUpperCase())
    .pipe(z.enum(values, { error: message }));

const statusQuery = (values, fallback, message) =>
  z.object({
    status: z
      .string()
      .optional()
      .transform((value) => value || fallback)
      .pipe(upperEnum(values, message)),
  });

export const ngoQueueQuery = paginationQuery.extend(
  statusQuery(["PENDING", "VERIFIED", "REJECTED"], "PENDING", "status must be PENDING, VERIFIED, or REJECTED").shape,
);

export const spamQueueQuery = paginationQuery;

export const ngoIdParams = idParams("ngoId");

// A super admin can only approve or reject from this endpoint.
export const ngoVerificationBody = z.object({
  verificationStatus: upperEnum(["VERIFIED", "REJECTED"], "verificationStatus must be VERIFIED or REJECTED"),
});

export const spamComplaintParams = idParams("complaintId");

export const spamDecisionBody = z.object({
  decision: upperEnum(["ALLOW", "BLOCK"], "decision must be ALLOW or BLOCK"),
});

// A reviewer changes the category, the severity, or both. Lowering severity needs a
// reason; that rule depends on the current value, so the service enforces it.
export const classificationCorrectionBody = z
  .object({
    category: upperEnum(allowedCategories, "category is not a known category").optional(),
    severity: upperEnum(allowedSeverities, "severity must be LOW, MEDIUM, HIGH or CRITICAL").optional(),
    reason: z
      .string({ error: "reason must be text" })
      .trim()
      .max(500, { error: "reason cannot exceed 500 characters" })
      .optional(),
  })
  .refine((body) => body.category !== undefined || body.severity !== undefined, {
    error: "Send a category or a severity to change",
  });

export const escalationQuery = paginationQuery.extend(
  statusQuery(["OPEN", "RESOLVED"], "OPEN", "status must be OPEN or RESOLVED").shape,
);

export const escalationIdParams = idParams("escalationId");

export const resolveEscalationBody = z.object({
  resolvedNote: z
    .string({ error: "resolvedNote must be text" })
    .trim()
    .max(500, { error: "resolvedNote cannot exceed 500 characters" })
    .optional(),
});

const NOTIFICATION_STATUSES = ["QUEUED", "PROCESSING", "SENT", "FAILED", "CANCELLED"];
const AGENT_STATUSES = ["SUCCESS", "FAILED"];

// Audit logs: both sources by default (each paged with the same page/limit),
// or one source with a status filter. Dates are ISO strings.
export const auditLogQuery = paginationQuery
  .extend({
    limit: paginationQuery.shape.limit.default(30),
    source: z.enum(["notifications", "agentRuns"], { error: "source must be notifications or agentRuns" }).optional(),
    status: z.string().trim().toUpperCase().optional(),
    complaintId: objectId.optional(),
    from: z.coerce.date({ error: "from must be a valid date" }).optional(),
    to: z.coerce.date({ error: "to must be a valid date" }).optional(),
  })
  .refine(
    (query) =>
      !query.status ||
      (query.source === "agentRuns" ? AGENT_STATUSES : query.source === "notifications" ? NOTIFICATION_STATUSES : [...NOTIFICATION_STATUSES]).includes(
        query.status,
      ),
    { error: "status is not valid for this source", path: ["status"] },
  );

// AI usage metrics: dates are ISO strings. The range defaults to the last 7 days
// and is capped at 90 days, the same retention as the AiCallLog TTL.
const DAY_MS = 24 * 60 * 60 * 1000;
export const AI_METRICS_DEFAULT_RANGE_DAYS = 7;
export const AI_METRICS_MAX_RANGE_DAYS = 90;

const isoDate = z
  .string({ error: "from and to must be ISO dates" })
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), { error: "from and to must be ISO dates" })
  .transform((value) => new Date(value));

// Recent model-health windows, newest first. The limit is bounded so one request stays small.
export const modelHealthQuery = z.object({
  limit: z.coerce
    .number({ error: "limit must be a number" })
    .int({ error: "limit must be a whole number" })
    .min(1, { error: "limit must be at least 1" })
    .max(60, { error: "limit cannot exceed 60" })
    .optional()
    .transform((value) => value ?? 14),
});

export const aiMetricsQuery = z
  .object({
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .transform(({ from, to }) => {
    const end = to ?? new Date();
    const start = from ?? new Date(end.getTime() - AI_METRICS_DEFAULT_RANGE_DAYS * DAY_MS);
    return { from: start, to: end };
  })
  .superRefine(({ from, to }, ctx) => {
    if (from >= to) {
      ctx.addIssue({ code: "custom", path: ["from"], message: "from must be before to" });
    } else if (to - from > AI_METRICS_MAX_RANGE_DAYS * DAY_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["from"],
        message: `the range cannot exceed ${AI_METRICS_MAX_RANGE_DAYS} days`,
      });
    }
  });
