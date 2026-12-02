import express from "express";
import rateLimit from "express-rate-limit";

import validate from "../middlewares/validate.js";
import { smsStatusBody } from "../validators/notificationWebhook.js";
import { smsStatusCallback } from "../controllers/notificationWebhookController.js";

const router = express.Router();

const webhookLimiter = rateLimit({ windowMs: 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false });

// Machine-to-machine: authenticated by the shared secret header, not a JWT.
router.post("/sms-status", webhookLimiter, validate({ body: smsStatusBody }), smsStatusCallback);

export default router;
