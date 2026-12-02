import { z } from "zod";

import { idParams } from "./common.js";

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

export const ngoQueueQuery = statusQuery(
  ["PENDING", "VERIFIED", "REJECTED"],
  "PENDING",
  "status must be PENDING, VERIFIED, or REJECTED",
);

export const ngoIdParams = idParams("ngoId");

// A super admin can only approve or reject from this endpoint.
export const ngoVerificationBody = z.object({
  verificationStatus: upperEnum(["VERIFIED", "REJECTED"], "verificationStatus must be VERIFIED or REJECTED"),
});

export const spamComplaintParams = idParams("complaintId");

export const spamDecisionBody = z.object({
  decision: upperEnum(["ALLOW", "BLOCK"], "decision must be ALLOW or BLOCK"),
});

export const escalationQuery = statusQuery(["OPEN", "RESOLVED"], "OPEN", "status must be OPEN or RESOLVED");

export const escalationIdParams = idParams("escalationId");

export const resolveEscalationBody = z.object({
  resolvedNote: z
    .string({ error: "resolvedNote must be text" })
    .trim()
    .max(500, { error: "resolvedNote cannot exceed 500 characters" })
    .optional(),
});
