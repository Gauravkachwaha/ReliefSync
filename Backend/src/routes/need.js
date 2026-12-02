import express from "express";
import { getAllNeeds, getNeedById } from "../controllers/needController.js";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";

import validate from "../middlewares/validate.js";
import { needIdParams, needListQuery } from "../validators/need.js";

const router = express.Router();

router.use(protect);
router.use(requireNgoMembership);
router.use(requireRole("admin", "coordinator"));

router.get("/", validate({ query: needListQuery }), getAllNeeds);
router.get("/:id", validate({ params: needIdParams }), getNeedById);

export default router;
