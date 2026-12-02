import express from "express";
import {
  getOperations,
  getOverview,
  getCriticalNeeds,
  getActiveAssignments,
  getVolunteerStats,
} from "../controllers/dashboardController.js";
import protect from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.js";
import { operationsQuery } from "../validators/operations.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";

const router = express.Router();

router.use(protect);
router.use(requireNgoMembership);
router.use(requireRole("admin", "coordinator"));

router.get("/overview", getOverview);
router.get("/operations", validate({ query: operationsQuery }), getOperations);
router.get("/critical-needs", getCriticalNeeds);
router.get("/active-assignments", getActiveAssignments);
router.get("/volunteer-stats", getVolunteerStats);

export default router;
