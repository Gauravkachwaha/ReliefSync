import { z } from "zod";

export const smsStatusBody = z.object({
  providerMessageId: z.string({ error: "providerMessageId is required" }).trim().min(1).max(200),
  status: z
    .string({ error: "status must be delivered, failed or undeliverable" })
    .transform((value) => value.trim().toUpperCase())
    .pipe(z.enum(["DELIVERED", "FAILED", "UNDELIVERABLE"], { error: "status must be delivered, failed or undeliverable" })),
});
