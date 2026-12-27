import express from "express";
import protect from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.js";
import {
  aiMetricsQuery,
  auditLogQuery,
  classificationCorrectionBody,
  escalationIdParams,
  modelHealthQuery,
  escalationQuery,
  ngoIdParams,
  ngoQueueQuery,
  ngoVerificationBody,
  resolveEscalationBody,
  spamComplaintParams,
  spamQueueQuery,
  spamDecisionBody,
} from "../validators/superAdmin.js";
import { operationsQuery } from "../validators/operations.js";
import {
  escalationProposalParams,
  proposalDecisionBody,
  proposalDecisionParams,
} from "../validators/agentProposal.js";
import {
  decideEscalationProposal,
  listEscalationProposals,
  runEscalationTriageNow,
} from "../controllers/agentProposalController.js";
import requireSuperAdmin from "../middlewares/superAdminMiddleware.js";
import { paginationQuery } from "../utils/pagination.js";
import { situationReportParams } from "../validators/situationReport.js";
import {
  generateSituationReportNow,
  getSituationReport,
  listSituationReports,
} from "../controllers/situationReportController.js";
import {
  getNgoVerificationQueue,
  updateNgoVerification,
  getSpamReviewQueue,
  resolveSpamReview,
  getEscalations,
  resolveEscalation,
  getAuditLogs,
  getSystemAnalytics,
  getAiMetrics,
  getModelHealth,
  getSystemHealth,
  getOperations,
  correctClassification,
} from "../controllers/superAdminController.js";

const router = express.Router();

router.use(protect);
router.use(requireSuperAdmin);

router.get("/operations", validate({ query: operationsQuery }), getOperations);

router.get("/ngos", validate({ query: ngoQueueQuery }), getNgoVerificationQueue);

router.patch(
  "/ngos/:ngoId/verification",
  validate({ params: ngoIdParams, body: ngoVerificationBody }),
  updateNgoVerification,
);

router.get("/spam-queue", validate({ query: spamQueueQuery }), getSpamReviewQueue);
router.patch(
  "/spam-queue/:complaintId/decision",
  validate({ params: spamComplaintParams, body: spamDecisionBody }),
  resolveSpamReview,
);

router.patch(
  "/complaints/:complaintId/classification",
  validate({ params: spamComplaintParams, body: classificationCorrectionBody }),
  correctClassification,
);

router.get("/escalations", validate({ query: escalationQuery }), getEscalations);
router.patch(
  "/escalations/:escalationId/resolve",
  validate({ params: escalationIdParams, body: resolveEscalationBody }),
  resolveEscalation,
);

router.get(
  "/escalations/:escalationId/agent-proposals",
  validate({ params: escalationProposalParams }),
  listEscalationProposals,
);
router.post(
  "/escalations/:escalationId/agent-proposals",
  validate({ params: escalationProposalParams }),
  runEscalationTriageNow,
);
router.patch(
  "/escalations/:escalationId/agent-proposals/:proposalId",
  validate({ params: proposalDecisionParams, body: proposalDecisionBody }),
  decideEscalationProposal,
);

router.get("/audit-logs", validate({ query: auditLogQuery }), getAuditLogs);
router.get("/analytics", getSystemAnalytics);
router.get("/ai-metrics", validate({ query: aiMetricsQuery }), getAiMetrics);
router.get("/model-health", validate({ query: modelHealthQuery }), getModelHealth);
router.get("/system-health", getSystemHealth);

router.get("/sitreps", validate({ query: paginationQuery }), listSituationReports);
router.post("/sitreps", generateSituationReportNow);
router.get("/sitreps/:id", validate({ params: situationReportParams }), getSituationReport);

export default router;
