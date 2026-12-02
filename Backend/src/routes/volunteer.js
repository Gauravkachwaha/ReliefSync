import express from "express";
import protect from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.js";
import {
  availabilityBody,
  notificationPreferencesBody,
  createVolunteerBody,
  updateVolunteerBody,
  volunteerListQuery,
  volunteerAccountBody,
  volunteerIdParams,
} from "../validators/volunteer.js";
import { requireNgoMembership, requireRole } from "../middlewares/authorizationMiddleware.js";
import {
  createVolunteer,
  createVolunteerLoginAccount,
  getAllVolunteers,
  getMyVolunteerProfile,
  getVolunteerById,
  updateMyAvailability,
  updateMyNotificationPreferences,
  updateVolunteer,
} from "../controllers/volunteerController.js";

const router = express.Router();

router.use(protect);
router.use(requireNgoMembership);

// Role guards run before validation so the wrong role always gets 403.
// Keep the /me routes above "/:id", otherwise "me" would be treated as an ID.
router.get("/me", requireRole("volunteer"), getMyVolunteerProfile);
router.patch("/me/availability", requireRole("volunteer"), validate({ body: availabilityBody }), updateMyAvailability);
router.patch(
  "/me/notification-preferences",
  requireRole("volunteer"),
  validate({ body: notificationPreferencesBody }),
  updateMyNotificationPreferences,
);

router.post("/", requireRole("admin"), validate({ body: createVolunteerBody }), createVolunteer);

router.post(
  "/:id/account",
  requireRole("admin"),
  validate({ params: volunteerIdParams, body: volunteerAccountBody }),
  createVolunteerLoginAccount,
);

router.get("/", requireRole("admin", "coordinator"), validate({ query: volunteerListQuery }), getAllVolunteers);
router.get("/:id", validate({ params: volunteerIdParams }), getVolunteerById);
router.put("/:id", requireRole("admin"), validate({ params: volunteerIdParams, body: updateVolunteerBody }), updateVolunteer);

export default router;
