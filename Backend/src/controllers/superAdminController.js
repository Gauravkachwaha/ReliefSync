import ngoRepository from "../repositories/ngoRepository.js";
import Complaint from "../models/Complaint.js";
import Escalation from "../models/Escalation.js";
import NotificationLog from "../models/NotificationLog.js";
import AgentRun from "../models/AgentRun.js";
import NGO from "../models/NGO.js";
import Volunteer from "../models/Volunteer.js";
import complaintService from "../services/complaintService.js";
import ngoRedispatchService from "../services/ngoRedispatchService.js";
import fingerprintClaimService from "../services/fingerprintClaimService.js";
import systemHealthService from "../services/systemHealthService.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

const getNgoVerificationQueue = async (req, res) => {
  const ngos = await ngoRepository.findByVerificationStatus(req.validatedQuery.status);

  res.json({
    success: true,
    count: ngos.length,
    data: ngos,
  });
};

const updateNgoVerification = async (req, res) => {
  const { verificationStatus } = req.body;

  const ngo = await ngoRepository.updateById(req.params.ngoId, { verificationStatus });

  if (!ngo) {
    throw AppError.notFound("NGO not found");
  }

  res.json({
    success: true,
    message: `NGO marked as ${verificationStatus}`,
    data: ngo,
  });
};

const getSpamReviewQueue = async (req, res) => {
  const complaints = await Complaint.find({
    $or: [{ status: "REVIEW_REQUIRED" }, { finalSpamDecision: "HOLD_FOR_REVIEW" }],
  }).sort({ createdAt: -1 });

  res.json({
    success: true,
    count: complaints.length,
    data: complaints,
  });
};

// A complaint can only be decided while it is actually awaiting review. The
// claim is one conditional update, so two admins deciding at once cannot both
// win, and a resolved or routed complaint can never be reset by a stale click.
const AWAITING_REVIEW = { $or: [{ status: "REVIEW_REQUIRED" }, { finalSpamDecision: "HOLD_FOR_REVIEW" }] };

const resolveSpamReview = async (req, res) => {
  const { decision } = req.body;
  const { complaintId } = req.params;

  const update =
    decision === "ALLOW"
      ? { finalSpamDecision: "ALLOW", status: "READY_FOR_ROUTING" }
      : { finalSpamDecision: "BLOCK", status: "BLOCKED" };

  const complaint = await Complaint.findOneAndUpdate({ _id: complaintId, ...AWAITING_REVIEW }, { $set: update }, { new: true });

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

  res.json({
    success: true,
    message: `Complaint marked as ${decision}`,
    data: complaint,
  });
};

const getEscalations = async (req, res) => {
  const escalations = await Escalation.find({ status: req.validatedQuery.status })
    .populate("complaintId", "complaintId originalText category severity locationHint status")
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    count: escalations.length,
    data: escalations,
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
    { new: true },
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
  const notifications = await NotificationLog.find().sort({ createdAt: -1 }).limit(30).lean();

  const agentRuns = await AgentRun.find()
    .populate("complaintId", "complaintId")
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();

  res.json({
    success: true,
    data: {
      notifications,
      agentRuns,
    },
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

const getSystemHealth = async (req, res) => {
  res.json({ success: true, data: await systemHealthService.getSystemHealth() });
};

export {
  getSystemHealth,
  getNgoVerificationQueue,
  updateNgoVerification,
  getSpamReviewQueue,
  resolveSpamReview,
  getEscalations,
  resolveEscalation,
  getAuditLogs,
  getSystemAnalytics,
};
