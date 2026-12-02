import { z } from "zod";

import { paginationQuery } from "../utils/pagination.js";
import { idParams, objectId } from "./common.js";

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
