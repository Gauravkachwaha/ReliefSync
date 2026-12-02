import { z } from "zod";

// Unicode-safe: String length counts UTF-16 units, which is fine for bounds
// that only exist to stop abuse (Hindi text is not penalised).
// Missing values read "X is required"; wrong types read "X must be a string".
const stringError = (label) => (issue) =>
  issue.input === undefined || issue.input === null ? `${label} is required` : `${label} must be a string`;

export const text = (max, { min = 0, label } = {}) => {
  let schema = z.string({ error: stringError(label || "Value") }).trim();
  if (min > 0) schema = schema.min(min, { error: `${label || "Value"} is required` });
  return schema.max(max, { error: `${label || "Value"} must be at most ${max} characters` });
};

export const requiredText = (max, label) => text(max, { min: 1, label });

// A string that is kept exactly as sent (passwords): never trimmed.
export const secret = (max, { min = 1, label = "Password" } = {}) =>
  z
    .string({ error: stringError(label) })
    .min(min, { error: `${label} must be at least ${min} characters` })
    .max(max, { error: `${label} must be at most ${max} characters` });

export const email = z
  .string({ error: stringError("Email") })
  .trim()
  .max(254, { error: "Email must be at most 254 characters" })
  .pipe(z.email({ error: "Enter a valid email address" }));

export const objectId = z
  .string({ error: "Invalid id" })
  .regex(/^[a-f\d]{24}$/i, { error: "Invalid id" });

// Route params: `/:id`, `/:complaintId`, ...
export const idParams = (...names) =>
  z.object(Object.fromEntries((names.length ? names : ["id"]).map((name) => [name, objectId])));

export const optionalText = (max, label) => text(max, { label }).optional();

// An array of bounded strings, capped in length.
export const stringList = (maxItems, maxLength, label = "List") =>
  z
    .array(text(maxLength, { min: 1, label: `${label} item` }), { error: `${label} must be an array` })
    .max(maxItems, { error: `${label} can have at most ${maxItems} items` });

export const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Optional coordinates, validated as a pair. Used for citizen reports, NGO
// service centres and volunteer base locations.
export const latitude = z
  .number({ error: "latitude must be a number between -90 and 90" })
  .min(-90, { error: "latitude must be between -90 and 90" })
  .max(90, { error: "latitude must be between -90 and 90" });

export const longitude = z
  .number({ error: "longitude must be a number between -180 and 180" })
  .min(-180, { error: "longitude must be between -180 and 180" })
  .max(180, { error: "longitude must be between -180 and 180" });

export const geoPoint = z.object({ latitude, longitude }, { error: "Provide latitude and longitude" });
