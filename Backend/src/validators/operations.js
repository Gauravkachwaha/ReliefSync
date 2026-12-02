import { z } from "zod";

import { objectId } from "./common.js";

export const PERIODS = { "24h": 24, "7d": 24 * 7, "30d": 24 * 30 };
const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

// ngoId is accepted so a request for someone else's data can be refused with a
// clear 403 (NGO routes) or used as a filter (super admin routes).
export const operationsQuery = z.object({
  period: z
    .string({ error: "period must be 24h, 7d or 30d" })
    .optional()
    .transform((value) => (value ? value.trim().toLowerCase() : "7d"))
    .pipe(z.enum(Object.keys(PERIODS), { error: "period must be 24h, 7d or 30d" })),
  severity: z
    .string({ error: "severity must be CRITICAL, HIGH, MEDIUM or LOW" })
    .optional()
    .transform((value) => (value ? value.trim().toUpperCase() : undefined))
    .pipe(z.enum(SEVERITIES, { error: "severity must be CRITICAL, HIGH, MEDIUM or LOW" }).optional()),
  ngoId: objectId.optional(),
});
