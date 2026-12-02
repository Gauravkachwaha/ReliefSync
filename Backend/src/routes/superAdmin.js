import express from "express";
import protect from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.js";
import {
  escalationIdParams,
  escalationQuery,
  ngoIdParams,
  ngoQueueQuery,
  ngoVerificationBody,
  resolveEscalationBody,
  spamComplaintParams,
  spamDecisionBody,
} from "../validators/superAdmin.js";
import requireSuperAdmin from "../middlewares/superAdminMiddleware.js";
import {
  getNgoVerificationQueue,
  updateNgoVerification,
  getSpamReviewQueue,
  resolveSpamReview,
  getEscalations,
  resolveEscalation,
  getAuditLogs,
  getSystemAnalytics,
  getSystemHealth,
} from "../controllers/superAdminController.js";

const router = express.Router();

router.use(protect);
router.use(requireSuperAdmin);

router.get("/ngos", validate({ query: ngoQueueQuery }), getNgoVerificationQueue);

router.patch(
  "/ngos/:ngoId/verification",
  validate({ params: ngoIdParams, body: ngoVerificationBody }),
  updateNgoVerification,
);

router.get("/spam-queue", getSpamReviewQueue);
router.patch(
  "/spam-queue/:complaintId/decision",
  validate({ params: spamComplaintParams, body: spamDecisionBody }),
  resolveSpamReview,
);

router.get("/escalations", validate({ query: escalationQuery }), getEscalations);
router.patch(
  "/escalations/:escalationId/resolve",
  validate({ params: escalationIdParams, body: resolveEscalationBody }),
  resolveEscalation,
);

router.get("/audit-logs", getAuditLogs);
router.get("/analytics", getSystemAnalytics);
router.get("/system-health", getSystemHealth);

export default router;
