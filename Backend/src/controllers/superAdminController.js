import ngoRepository from "../repositories/ngoRepository.js";
import Complaint from "../models/Complaint.js";
import Escalation from "../models/Escalation.js";
import NotificationLog from "../models/NotificationLog.js";
import AgentRun from "../models/AgentRun.js";
import NGO from "../models/NGO.js";
import Volunteer from "../models/Volunteer.js";
import complaintService from "../services/complaintService.js";
import ngoRedispatchService from "../services/ngoRedispatchService.js";
import ngoVerificationService from "../services/ngoVerificationService.js";
import fingerprintClaimService from "../services/fingerprintClaimService.js";
import systemHealthService from "../services/systemHealthService.js";
import aiMetricsService from "../services/aiMetricsService.js";
import reviewService from "../services/reviewService.js";
import modelHealthService from "../services/modelHealthService.js";
import operationsMetricsService from "../services/operationsMetricsService.js";
import { buildPagination, paginate } from "../utils/pagination.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

const getNgoVerificationQueue = async (req, res) => {
  const { status, page, limit } = req.validatedQuery;
  const { items, pagination } = await ngoRepository.findPageByVerificationStatus(status, { page, limit });

  res.json({
    success: true,
    count: items.length,
    data: items,
    pagination,
  });
};

const updateNgoVerification = async (req, res) => {
  const { verificationStatus } = req.body;

  const ngo = await ngoVerificationService.setStatus(req.params.ngoId, verificationStatus);

  res.json({
    success: true,
    message: `NGO marked as ${verificationStatus}`,
    data: ngo,
  });
};

const getSpamReviewQueue = async (req, res) => {
  const { items, pagination } = await paginate(
    Complaint,
    { $or: [{ status: "REVIEW_REQUIRED" }, { finalSpamDecision: "HOLD_FOR_REVIEW" }] },
    { ...req.validatedQuery },
  );

  res.json({
    success: true,
    count: items.length,
    data: items,
    pagination,
  });
};

// A complaint can only be decided while it is actually awaiting review. The
// claim is one conditional update, so two admins deciding at once cannot both
// win, and a resolved or routed complaint can never be reset by a stale click.
const NOTIFICATION_STATUSES = ["QUEUED", "PROCESSING", "SENT", "FAILED", "CANCELLED"];
const AGENT_STATUSES = ["SUCCESS", "FAILED"];

const AWAITING_REVIEW = { $or: [{ status: "REVIEW_REQUIRED" }, { finalSpamDecision: "HOLD_FOR_REVIEW" }] };

const resolveSpamReview = async (req, res) => {
  const { decision } = req.body;
  const { complaintId } = req.params;

  const update =
    decision === "ALLOW"
      ? { finalSpamDecision: "ALLOW", status: "READY_FOR_ROUTING" }
      : { finalSpamDecision: "BLOCK", status: "BLOCKED" };

  const complaint = await Complaint.findOneAndUpdate({ _id: complaintId, ...AWAITING_REVIEW }, { $set: update }, { returnDocument: "after" });

  if (!complaint) {
    if (await Complaint.exists({ _id: complaintId })) {
      throw AppError.conflict("This complaint is not awaiting spam review");
    }
    throw AppError.notFound("Complaint not found");
  }

  if (decision === "ALLOW") {
    if (!complaint.category) {
      complaintService.processAllowedComplaint(complaint).catch((err) => {
        logger.error({ err: err.message }, "Spam override processing failed");
      });
    } else {
      ngoRedispatchService
        .dispatchNextNgoWave({
          complaintId: complaint._id,
          trigger: "INITIAL_ROUTING",
        })
        .catch((err) => {
          logger.error({ err: err.message }, "NGO routing failed after spam override");
        });
    }
  } else {
    await fingerprintClaimService.release(complaint.contentFingerprint, complaint.complaintId);
  }

  // The decision is recorded as a label. A failed label write is logged, not
  // returned as an error: the reviewer's decision has already been applied.
  try {
    await reviewService.recordSpamDecision({ complaint, decision, reviewerId: req.user.id });
  } catch (err) {
    logger.error({ err: err.message, complaintId: String(complaint._id) }, "Spam decision label was not recorded");
  }

  res.json({
    success: true,
    message: `Complaint marked as ${decision}`,
    data: complaint,
  });
};

const correctClassification = async (req, res) => {
  const { complaintId } = req.params;
  const { category, severity, reason } = req.body;

  const complaint = await reviewService.correctClassification({
    complaintId,
    reviewerId: req.user.id,
    category,
    severity,
    reason,
  });

  res.json({
    success: true,
    message: "Classification updated",
    data: complaint,
  });
};

const getEscalations = async (req, res) => {
  const { status, page, limit } = req.validatedQuery;
  const { items, pagination } = await paginate(Escalation, { status }, {
    page,
    limit,
    configure: (query) =>
      query.populate("complaintId", "complaintId originalText category severity locationHint status"),
  });

  res.json({
    success: true,
    count: items.length,
    data: items,
    pagination,
  });
};

const resolveEscalation = async (req, res) => {
  const { escalationId } = req.params;

  // Only an open escalation can be resolved, atomically.
  const escalation = await Escalation.findOneAndUpdate(
    { _id: escalationId, status: "OPEN" },
    {
      $set: {
        status: "RESOLVED",
        isActive: false,
        resolvedAt: new Date(),
        resolvedNote: req.body.resolvedNote || "Resolved by Super Admin.",
      },
    },
    { returnDocument: "after" },
  );

  if (!escalation) {
    if (await Escalation.exists({ _id: escalationId })) {
      throw AppError.conflict("This escalation is already resolved");
    }
    throw AppError.notFound("Escalation not found");
  }

  res.json({
    success: true,
    message: "Escalation resolved successfully",
    data: escalation,
  });
};

const getAuditLogs = async (req, res) => {
  const { page, limit, source, status, complaintId, from, to } = req.validatedQuery;

  const filterFor = (statusValues) => {
    const filter = {};
    if (status && statusValues.includes(status)) filter.status = status;
    if (complaintId) filter.complaintId = complaintId;
    if (from || to) filter.createdAt = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
    return filter;
  };

  const wantNotifications = !source || source === "notifications";
  const wantAgentRuns = !source || source === "agentRuns";
  // A status that only exists on one source narrows the unfiltered view to it.
  const skipNotifications = !source && status && !NOTIFICATION_STATUSES.includes(status);
  const skipAgentRuns = !source && status && !AGENT_STATUSES.includes(status);

  const empty = { items: [], pagination: buildPagination({ page, limit, total: 0 }) };

  const [notifications, agentRuns] = await Promise.all([
    wantNotifications && !skipNotifications
      ? paginate(NotificationLog, filterFor(NOTIFICATION_STATUSES), { page, limit, configure: (q) => q.lean() })
      : empty,
    wantAgentRuns && !skipAgentRuns
      ? paginate(AgentRun, filterFor(AGENT_STATUSES), {
          page,
          limit,
          configure: (q) => q.populate("complaintId", "complaintId").lean(),
        })
      : empty,
  ]);

  res.json({
    success: true,
    data: { notifications: notifications.items, agentRuns: agentRuns.items },
    pagination: { notifications: notifications.pagination, agentRuns: agentRuns.pagination },
  });
};

const getSystemAnalytics = async (req, res) => {
  const totalComplaints = await Complaint.countDocuments();
  const spamCount = await Complaint.countDocuments({ finalSpamDecision: "BLOCK" });
  const activeCases = await Complaint.countDocuments({
    status: {
      $in: ["NGO_ACCEPTED", "VOLUNTEER_MATCHING", "PARTIALLY_ASSIGNED", "FULLY_ASSIGNED", "IN_PROGRESS"],
    },
  });
  const resolvedCases = await Complaint.countDocuments({ status: "RESOLVED" });
  const totalNgos = await NGO.countDocuments();
  const verifiedNgos = await NGO.countDocuments({ verificationStatus: "VERIFIED" });
  const totalVolunteers = await Volunteer.countDocuments();

  res.json({
    success: true,
    data: {
      totalComplaints,
      spamCount,
      activeCases,
      resolvedCases,
      totalNgos,
      verifiedNgos,
      totalVolunteers,
    },
  });
};

const getModelHealth = async (req, res) => {
  res.json({ success: true, data: await modelHealthService.listRecent(req.validatedQuery.limit) });
};

const getAiMetrics = async (req, res) => {
  res.json({ success: true, data: await aiMetricsService.getSummary(req.validatedQuery) });
};

const getSystemHealth = async (req, res) => {
  res.json({ success: true, data: await systemHealthService.getSystemHealth() });
};

// Same metrics platform-wide, optionally narrowed to one NGO.
const getOperations = async (req, res) => {
  const { period, severity, ngoId } = req.validatedQuery;

  res.json({ success: true, data: await operationsMetricsService.getMetrics({ ngoId: ngoId || null, period, severity }) });
};

export {
  getOperations,
  getSystemHealth,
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
  correctClassification,
};
