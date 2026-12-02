import express from "express";
import { getRecommendedVolunteers } from "../controllers/matchingController.js";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";

import validate from "../middlewares/validate.js";
import { matchingNeedParams } from "../validators/need.js";

const router = express.Router();

router.use(protect);
router.use(requireNgoMembership);
router.use(requireRole("admin", "coordinator"));

router.get(
  "/needs/:needId/recommendations",
  validate({ params: matchingNeedParams }),
  getRecommendedVolunteers,
);

export default router;
