import express from "express";
import {
  createAssignment,
  getAllAssignments,
  updateAssignmentStatus,
} from "../controllers/assignmentController.js";
import validate from "../middlewares/validate.js";
import { assignmentPageQuery, assignmentStatusBody, assignmentStatusParams, createAssignmentBody } from "../validators/volunteer.js";
import protect from "../middlewares/authMiddleware.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";

const router = express.Router();

router.use(protect);
router.use(requireNgoMembership);
router.use(requireRole("admin", "coordinator"));

router.post("/", validate({ body: createAssignmentBody }), createAssignment);
router.get("/", validate({ query: assignmentPageQuery }), getAllAssignments);
router.put(
  "/:id/status",
  validate({ params: assignmentStatusParams, body: assignmentStatusBody }),
  updateAssignmentStatus,
);

export default router;
