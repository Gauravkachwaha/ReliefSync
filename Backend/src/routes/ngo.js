import express from "express";
import rateLimit from "express-rate-limit";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";
import {
  getIncomingCaseOffers,
  getMyNgoProfile,
  respondToCaseOffer,
  updateMyNgoProfile,
} from "../controllers/ngoController.js";
import { getAssistantConversation, postAssistantMessage } from "../controllers/assistantController.js";
import { getAgentConfig } from "../config/agentConfig.js";

import validate from "../middlewares/validate.js";
import {
  offerIdParams,
  offerStatusQuery,
  respondToOfferBody,
  updateNgoProfileBody,
} from "../validators/ngo.js";
import { assistantConversationParams, assistantMessageBody } from "../validators/assistant.js";

const router = express.Router();

// Limited per user, not per IP, so staff who share one office address do not share a budget.
const assistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: getAgentConfig().assistantRateLimitPerMinute,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user.id,
  message: { success: false, code: "RATE_LIMITED", message: "Too many assistant messages. Please wait a minute." },
});

router.use(protect);
router.use(requireNgoMembership);
router.use(requireRole("admin", "coordinator"));

router.get("/me", getMyNgoProfile);

// Admin-only checks run before validation so other roles always get 403.
router.patch("/me", requireRole("admin"), validate({ body: updateNgoProfileBody }), updateMyNgoProfile);

router.get("/case-offers", validate({ query: offerStatusQuery }), getIncomingCaseOffers);

router.patch(
  "/case-offers/:offerId/respond",
  requireRole("admin"),
  validate({ params: offerIdParams, body: respondToOfferBody }),
  respondToCaseOffer,
);

router.post(
  "/assistant/messages",
  assistantLimiter,
  validate({ body: assistantMessageBody }),
  postAssistantMessage,
);

router.get(
  "/assistant/conversations/:id",
  validate({ params: assistantConversationParams }),
  getAssistantConversation,
);

export default router;
