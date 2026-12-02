import express from "express";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";
import validate from "../middlewares/validate.js";
import { assignmentIdParams, assignmentListQuery, progressBody } from "../validators/volunteer.js";
import {
  getMyAssignments,
  updateMyAssignmentProgress,
} from "../controllers/volunteerAssignmentController.js";

const router = express.Router();

router.use(protect);
router.use(requireNgoMembership);
router.use(requireRole("volunteer"));

router.get("/me", validate({ query: assignmentListQuery }), getMyAssignments);

router.patch(
  "/:assignmentId/progress",
  validate({ params: assignmentIdParams, body: progressBody }),
  updateMyAssignmentProgress,
);

export default router;
