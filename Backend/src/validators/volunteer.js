import { z } from "zod";

import { email, geoPoint, idParams, requiredText, secret, stringList, text } from "./common.js";
import { paginationQuery } from "../utils/pagination.js";
import { OFFER_STATUSES } from "./ngo.js";

export const AVAILABILITY = ["available", "busy", "on_assignment", "offline"];
export const VOLUNTEER_VERIFICATION = ["VERIFIED", "SUSPENDED"];
const ASSIGNMENT_STATUSES = ["assigned", "travelling", "in_progress", "completed", "cancelled"];
// "completed" is deliberately absent: only the volunteer can confirm completion.
const NGO_SETTABLE_STATUSES = ["pending", "assigned", "travelling", "in_progress", "cancelled"];

const lowerEnum = (values, message) =>
  z
    .string({ error: message })
    .transform((value) => value.trim().toLowerCase())
    .pipe(z.enum(values, { error: message }));

const maxActiveAssignments = z.coerce
  .number({ error: "maxActiveAssignments must be an integer from 1 to 20" })
  .int({ error: "maxActiveAssignments must be an integer from 1 to 20" })
  .min(1, { error: "maxActiveAssignments must be an integer from 1 to 20" })
  .max(20, { error: "maxActiveAssignments must be an integer from 1 to 20" });

const availabilityMessage = "availability must be available, busy, on_assignment, or offline";

export const createVolunteerBody = z.object({
  name: requiredText(120, "name"),
  email: email.transform((value) => value.toLowerCase()),
  location: requiredText(150, "location"),
  phone: text(30, { label: "phone" }).nullish(),
  skills: stringList(20, 80, "skills").min(1, { error: "Provide at least one volunteer skill" }),
  preferredAreas: stringList(20, 120, "preferredAreas").optional(),
  baseLocation: geoPoint.nullable().optional(),
  maxActiveAssignments: maxActiveAssignments.optional(),
});

export const updateVolunteerBody = z
  .object({
    name: requiredText(120, "name").optional(),
    phone: text(30, { label: "phone" }).nullish(),
    location: requiredText(150, "location").optional(),
    skills: stringList(20, 80, "skills").min(1, { error: "A volunteer must have at least one skill" }).optional(),
    preferredAreas: stringList(20, 120, "preferredAreas").optional(),
    // null clears the base location.
    baseLocation: geoPoint.nullable().optional(),
    availability: lowerEnum(AVAILABILITY, availabilityMessage).optional(),
    verificationStatus: z
      .string({ error: "verificationStatus must be VERIFIED or SUSPENDED" })
      .transform((value) => value.trim().toUpperCase())
      .pipe(z.enum(VOLUNTEER_VERIFICATION, { error: "verificationStatus must be VERIFIED or SUSPENDED" }))
      .optional(),
    maxActiveAssignments: maxActiveAssignments.optional(),
    isActive: z.boolean({ error: "isActive must be true or false" }).optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    error: "Provide at least one valid volunteer field to update",
  });

export const volunteerAccountBody = z.object({
  password: secret(128, { min: 8, label: "password" }),
});

export const availabilityBody = z.object({
  availability: lowerEnum(AVAILABILITY, availabilityMessage),
});

// Turning SMS on records consent with a timestamp; turning it off withdraws it.
export const notificationPreferencesBody = z.object({
  sms: z.boolean({ error: "sms must be true or false" }),
});

export const volunteerIdParams = idParams("id");

export const volunteerOfferStatusQuery = z.object({
  status: z
    .string()
    .optional()
    .default("PENDING")
    .transform((value) => value.toUpperCase())
    .pipe(z.enum(OFFER_STATUSES, { error: "status must be PENDING, ACCEPTED, REJECTED, EXPIRED, or CANCELLED" })),
});

export const volunteerOfferIdParams = idParams("offerId");

export const assignmentListQuery = z.object({
  status: z
    .string()
    .optional()
    .transform((value) => (value ? value.trim().toLowerCase() : "active"))
    .pipe(
      z.enum(["active", ...ASSIGNMENT_STATUSES], {
        error: "status must be ACTIVE, assigned, travelling, in_progress, completed, or cancelled",
      }),
    ),
});

export const assignmentIdParams = idParams("assignmentId");

export const progressBody = z.object({
  status: lowerEnum(ASSIGNMENT_STATUSES, `status must be one of: ${ASSIGNMENT_STATUSES.join(", ")}`),
  message: z
    .string({ error: "message must be text" })
    .trim()
    .max(500, { error: "message cannot exceed 500 characters" })
    .optional(),
});

export const createAssignmentBody = z.object({
  needId: z.string({ error: "needId and volunteerId are required" }).regex(/^[a-f\d]{24}$/i, { error: "Invalid needId" }),
  volunteerId: z
    .string({ error: "needId and volunteerId are required" })
    .regex(/^[a-f\d]{24}$/i, { error: "Invalid volunteerId" }),
});

export const assignmentStatusParams = idParams("id");

export const assignmentStatusBody = z.object({
  // "completed" is accepted here so the service can answer with its specific
  // explanation of why only the volunteer may complete an assignment.
  status: lowerEnum(
    [...NGO_SETTABLE_STATUSES, "completed"],
    `status must be one of: ${NGO_SETTABLE_STATUSES.join(", ")}`,
  ),
  notes: text(1000, { label: "notes" }).optional(),
});

// Roster filters. `q` searches name, email and location (case-insensitive).
export const volunteerListQuery = paginationQuery.extend({
  availability: lowerEnum(AVAILABILITY, availabilityMessage).optional(),
  verificationStatus: z
    .string()
    .transform((value) => value.trim().toUpperCase())
    .pipe(z.enum(VOLUNTEER_VERIFICATION, { error: "verificationStatus must be VERIFIED or SUSPENDED" }))
    .optional(),
  q: text(100, { label: "q" }).optional(),
  skill: text(80, { label: "skill" }).optional(),
});

export const assignmentPageQuery = paginationQuery.extend({
  status: z
    .string()
    .transform((value) => value.trim().toLowerCase())
    .pipe(z.enum(["pending", ...ASSIGNMENT_STATUSES], { error: "status is not a valid assignment status" }))
    .optional(),
});
