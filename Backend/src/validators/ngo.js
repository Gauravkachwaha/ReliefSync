import { z } from "zod";

import { geoPoint, idParams } from "./common.js";

export const NGO_CATEGORIES = [
  "MEDICAL_SUPPORT",
  "FOOD_RELIEF",
  "SHELTER_SUPPORT",
  "DISASTER_RELIEF",
  "WOMEN_CHILD_SAFETY",
  "CIVIC_GRIEVANCE",
  "GENERAL_SUPPORT",
];

export const OFFER_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "EXPIRED", "CANCELLED"];

const unique = (values) => [...new Set(values)];

const upperTrimmed = (value) => (typeof value === "string" ? value.trim().toUpperCase() : value);

export const supportedCategories = z
  .array(
    z.preprocess(upperTrimmed, z.string().min(1).pipe(z.enum(NGO_CATEGORIES, { error: "Unsupported category" }))),
    { error: "supportedCategories must be an array with at most 20 values" },
  )
  .max(20, { error: "supportedCategories must be an array with at most 20 values" })
  .transform(unique);

export const serviceAreas = z
  .array(z.string({ error: "serviceAreas must contain text" }).trim(), {
    error: "serviceAreas must be an array with at most 30 values",
  })
  .max(30, { error: "serviceAreas must be an array with at most 30 values" })
  .refine((areas) => areas.every((area) => area.length <= 120), {
    error: "Each service area must contain at most 120 characters",
  })
  .transform((areas) => unique(areas.filter(Boolean)));

export const capacityConfig = z.object(
  {
    maxConcurrentCases: z.coerce
      .number({ error: "capacityConfig.maxConcurrentCases must be an integer from 1 to 500" })
      .int({ error: "capacityConfig.maxConcurrentCases must be an integer from 1 to 500" })
      .min(1, { error: "capacityConfig.maxConcurrentCases must be an integer from 1 to 500" })
      .max(500, { error: "capacityConfig.maxConcurrentCases must be an integer from 1 to 500" })
      .optional(),
    autoDispatchEnabled: z
      .boolean({ error: "capacityConfig.autoDispatchEnabled must be true or false" })
      .optional(),
  },
  { error: "capacityConfig must be an object" },
);

export const responseSlaMinutes = z.coerce
  .number({ error: "responseSlaMinutes must be an integer from 5 to 1440" })
  .int({ error: "responseSlaMinutes must be an integer from 5 to 1440" })
  .min(5, { error: "responseSlaMinutes must be an integer from 5 to 1440" })
  .max(1440, { error: "responseSlaMinutes must be an integer from 5 to 1440" });

export const serviceRadiusKm = z
  .number({ error: "serviceRadiusKm must be a number from 1 to 500" })
  .min(1, { error: "serviceRadiusKm must be a number from 1 to 500" })
  .max(500, { error: "serviceRadiusKm must be a number from 1 to 500" });

export const updateNgoProfileBody = z
  .object({
    // null clears the service centre.
    serviceCenter: geoPoint.nullable().optional(),
    serviceRadiusKm: serviceRadiusKm.optional(),
    supportedCategories: supportedCategories.optional(),
    serviceAreas: serviceAreas.optional(),
    capacityConfig: capacityConfig.optional(),
    responseSlaMinutes: responseSlaMinutes.optional(),
  })
  .refine(
    (body) =>
      body.serviceCenter !== undefined ||
      body.serviceRadiusKm !== undefined ||
      body.supportedCategories !== undefined ||
      body.serviceAreas !== undefined ||
      body.responseSlaMinutes !== undefined ||
      body.capacityConfig?.maxConcurrentCases !== undefined ||
      body.capacityConfig?.autoDispatchEnabled !== undefined,
    { error: "Provide at least one valid profile field to update" },
  );

export const offerStatusQuery = z.object({
  status: z
    .string()
    .optional()
    .default("PENDING")
    .transform((value) => value.toUpperCase())
    .pipe(z.enum(OFFER_STATUSES, { error: "status must be PENDING, ACCEPTED, REJECTED, EXPIRED, or CANCELLED" })),
});

export const offerIdParams = idParams("offerId");

export const respondToOfferBody = z.object({
  decision: z
    .string({ error: "decision must be ACCEPT or REJECT" })
    .transform((value) => value.trim().toUpperCase())
    .pipe(z.enum(["ACCEPT", "REJECT"], { error: "decision must be ACCEPT or REJECT" })),
});
