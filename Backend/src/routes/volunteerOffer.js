import express from "express";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";
import validate from "../middlewares/validate.js";
import { respondToOfferBody } from "../validators/ngo.js";
import { volunteerOfferIdParams, volunteerOfferStatusQuery } from "../validators/volunteer.js";
import {
  getMyVolunteerOffers,
  getNgoVolunteerOffers,
  respondToVolunteerOffer,
} from "../controllers/volunteerOfferController.js";

const router = express.Router();

router.use(protect);
router.use(requireNgoMembership);

// Keep these above /:offerId/respond. Role guards run before validation.
router.get("/ngo", requireRole("admin", "coordinator"), validate({ query: volunteerOfferStatusQuery }), getNgoVolunteerOffers);

router.get("/me", requireRole("volunteer"), validate({ query: volunteerOfferStatusQuery }), getMyVolunteerOffers);

router.patch(
  "/:offerId/respond",
  requireRole("volunteer"),
  validate({ params: volunteerOfferIdParams, body: respondToOfferBody }),
  respondToVolunteerOffer,
);

export default router;
