import { z } from "zod";

import { email, requiredText, secret, text } from "./common.js";
import { capacityConfig, responseSlaMinutes, serviceAreas, supportedCategories } from "./ngo.js";

// Only these fields are accepted from a client. verificationStatus, role,
// isActive, createdBy and impact fields are server-controlled and are dropped.
export const registerNgoBody = z.object(
  {
    ngo: z.object(
      {
        name: requiredText(150, "NGO name"),
        email,
        phone: text(30, { label: "Phone" }).optional(),
        address: text(300, { label: "Address" }).optional(),
        website: text(200, { label: "Website" }).optional(),
        // Routing profile, validated exactly like PATCH /api/ngo/me.
        supportedCategories: supportedCategories.optional(),
        serviceAreas: serviceAreas.optional(),
        capacityConfig: capacityConfig.optional(),
        responseSlaMinutes: responseSlaMinutes.optional(),
      },
      { error: "NGO and admin data are required" },
    ),
    admin: z.object(
      {
        name: requiredText(120, "Admin name"),
        email,
        password: secret(128, { min: 8 }),
      },
      { error: "NGO and admin data are required" },
    ),
  },
  { error: "NGO and admin data are required" },
);

// Login stays lenient on format (existing accounts) but bounds and types input.
export const loginBody = z.object({
  email: requiredText(254, "Email"),
  password: secret(128),
});

export const forgotPasswordBody = z.object({ email });

// Tokens are 64 hex characters; anything else is rejected before a lookup.
const recoveryToken = z
  .string({ error: "A valid token is required" })
  .trim()
  .regex(/^[a-f0-9]{64}$/i, { error: "This link is not valid" });

export const resetPasswordBody = z.object({
  token: recoveryToken,
  password: secret(128, { min: 8 }),
});

export const verifyEmailBody = z.object({ token: recoveryToken });
