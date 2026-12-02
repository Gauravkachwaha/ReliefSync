import express from "express";
import { generateSummary } from "../controllers/summaryController.js";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";

import validate from "../middlewares/validate.js";
import { generateSummaryBody } from "../validators/need.js";

const router = express.Router();

router.use(protect);
router.use(requireNgoMembership);
router.use(requireRole("admin", "coordinator"));
router.post("/generate", validate({ body: generateSummaryBody }), generateSummary);

export default router;
