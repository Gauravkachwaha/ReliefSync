import crypto from "node:crypto";

import notificationRepository from "../repositories/notificationRepository.js";
import { getSmsConfig } from "../config/smsConfig.js";
import { AppError } from "../utils/AppError.js";

const safeEqual = (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};

// Delivery receipts from the SMS provider. Off (404) until a shared secret is
// configured; the secret is compared in constant time. Repeated or late
// callbacks are harmless: status only moves forward from ACCEPTED.
const smsStatusCallback = async (req, res) => {
  const { webhookSecret } = getSmsConfig();
  if (!webhookSecret) throw AppError.notFound("Not found");
  if (!safeEqual(req.get("x-webhook-secret") || "", webhookSecret)) throw AppError.unauthenticated("Invalid webhook secret");

  const { providerMessageId, status } = req.body;
  const updated = await notificationRepository.updateDeliveryStatus(providerMessageId, status);

  res.json({ success: true, data: { updated: Boolean(updated) } });
};

export { smsStatusCallback };
