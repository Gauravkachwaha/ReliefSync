import express from "express";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";
import {
  getIncomingCaseOffers,
  getMyNgoProfile,
  respondToCaseOffer,
  updateMyNgoProfile,
} from "../controllers/ngoController.js";

import validate from "../middlewares/validate.js";
import {
  offerIdParams,
  offerStatusQuery,
  respondToOfferBody,
  updateNgoProfileBody,
} from "../validators/ngo.js";

const router = express.Router();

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

export default router;
