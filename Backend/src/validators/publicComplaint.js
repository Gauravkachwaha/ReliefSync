import { z } from "zod";

import { latitude, longitude, text } from "./common.js";

export const SOURCE_TYPES = ["TEXT", "AUDIO", "PDF", "IMAGE", "DOCUMENT"];

// Public ids look like RS-1A2B3C4D5E6F. Accept a bounded safe alphabet so
// nothing but plain identifiers reaches a query.
export const complaintIdParams = z.object({
  complaintId: z
    .string({ error: "Invalid complaint id" })
    .regex(/^[A-Za-z0-9-]{3,40}$/, { error: "Invalid complaint id" }),
});

export const trackingToken = z
  .string({ error: "A valid private tracking token is required" })
  .trim()
  .min(1, { error: "A valid private tracking token is required" })
  .max(256, { error: "A valid private tracking token is required" });

// The text is passed on exactly as sent (only its trimmed length is checked)
// so duplicate fingerprints stay stable for existing clients.
const boundedBody = (label, min, max) =>
  z
    .string({ error: `${label} must be text` })
    .refine((value) => value.trim().length >= min, {
      error: `${label} must contain at least ${min} characters`,
    })
    .refine((value) => value.trim().length <= max, {
      error: `${label} cannot exceed ${max} characters`,
    });

const locationHint = z
  .union([text(300, { label: "locationHint" }), z.null()], {
    error: "locationHint must be text with at most 300 characters",
  })
  .optional()
  .transform((value) => value ?? undefined);

export const submitComplaintBody = z.object({
  text: boundedBody("Complaint text", 5, 5000),
  locationHint,
  // Optional, volunteered with explicit consent in the browser. Both or neither.
  latitude: latitude.optional(),
  longitude: longitude.optional(),
  locationAccuracyM: z
    .number({ error: "locationAccuracyM must be a positive number" })
    .positive({ error: "locationAccuracyM must be a positive number" })
    .max(1_000_000, { error: "locationAccuracyM is too large" })
    .optional(),
  sourceType: z
    .string({ error: "Invalid sourceType" })
    .transform((value) => value.toUpperCase())
    .pipe(z.enum(SOURCE_TYPES, { error: "Invalid sourceType" }))
    .default("TEXT"),
});

export const submitComplaintWithCoordinates = submitComplaintBody.refine(
  (body) => (body.latitude === undefined) === (body.longitude === undefined),
  { error: "Send both latitude and longitude, or neither", path: ["latitude"] },
);

export const feedbackBody = z.object({
  token: trackingToken,
  rating: z.coerce
    .number({ error: "Rating must be an integer between 1 and 5" })
    .int({ error: "Rating must be an integer between 1 and 5" })
    .min(1, { error: "Rating must be an integer between 1 and 5" })
    .max(5, { error: "Rating must be an integer between 1 and 5" }),
  // Comments are optional free text; they are cut to 1000 characters.
  comments: z
    .string()
    .optional()
    .catch(undefined)
    .transform((value) => (value ? value.trim().slice(0, 1000) : "")),
});

export const clarificationBody = z.object({
  token: trackingToken,
  additionalText: boundedBody("additionalText", 3, 2000),
  locationHint,
});

// The tracking token travels only in the X-Tracking-Token header. A token in the
// query string would end up in URLs, access logs and Referer headers, so it is refused.
export const trackQuery = z.object({
  token: z
    .undefined({ error: "Send the tracking token in the X-Tracking-Token header, not the URL" })
    .optional(),
});
