import complaintService from "../services/complaintService.js";
import Complaint from "../models/Complaint.js";
import ngoImpactService from "../services/ngoImpactService.js";
import crypto from "crypto";
import { AppError } from "../utils/AppError.js";
import { trackingToken } from "../validators/publicComplaint.js";
import { logger } from "../utils/logger.js";

const submitGuestComplaint = async (req, res) => {
  const { text, locationHint, sourceType, latitude, longitude, locationAccuracyM } = req.body;

  const result = await complaintService.createGuestComplaint({
    text,
    locationHint,
    sourceType,
    latitude,
    longitude,
    locationAccuracyM,
  });

  res.status(201).json({
    success: true,
    message: result.message,
    data: result,
  });
};

const trackGuestComplaint = async (req, res) => {
  // The header keeps the token out of URLs, access logs and Referer headers.
  // The query string is still accepted (deprecated) for existing clients.
  const parsed = trackingToken.safeParse(req.get("x-tracking-token") || req.validatedQuery.token);

  if (!parsed.success) {
    throw AppError.badRequest("A valid private tracking token is required");
  }

  const complaint = await complaintService.getTrackedComplaint(req.params.complaintId, parsed.data);

  res.json({
    success: true,
    data: complaint,
  });
};

const hashTrackingToken = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

const submitComplaintFeedback = async (req, res) => {
  const { complaintId } = req.params;
  const { token, rating, comments } = req.body;

  const complaint = await Complaint.findOne({ complaintId }).select("+guestTrackingTokenHash");

  if (!complaint) {
    throw AppError.notFound("Complaint not found");
  }

  // Verify token
  const submittedTokenHash = hashTrackingToken(token);
  const storedHashBuffer = Buffer.from(complaint.guestTrackingTokenHash, "hex");
  const submittedHashBuffer = Buffer.from(submittedTokenHash, "hex");

  if (
    storedHashBuffer.length !== submittedHashBuffer.length ||
    !crypto.timingSafeEqual(storedHashBuffer, submittedHashBuffer)
  ) {
    throw AppError.unauthenticated("Invalid tracking token");
  }

  if (complaint.status !== "RESOLVED") {
    throw AppError.badRequest("Feedback can only be submitted for resolved complaints");
  }

  complaint.feedback = {
    rating,
    comments,
    submittedAt: new Date(),
  };

  await complaint.save();

  // Trigger NGO impact score recalculation if the complaint has an accepted NGO
  if (complaint.acceptedNgoId) {
    ngoImpactService.recalculateNgoImpact(complaint.acceptedNgoId).catch((err) => {
      logger.error({ err: err.message }, "NGO impact recalculation error after feedback");
    });
  }

  res.json({
    success: true,
    message: "Feedback submitted successfully",
    data: {
      complaintId: complaint.complaintId,
      feedback: complaint.feedback,
    },
  });
};

const submitComplaintClarification = async (req, res) => {
  const { token, additionalText, locationHint } = req.body;

  const result = await complaintService.submitClarification({
    complaintId: req.params.complaintId,
    trackingToken: token,
    additionalText,
    locationHint,
  });

  res.json({
    success: true,
    message: result.message,
    data: result,
  });
};

export {
  submitGuestComplaint,
  trackGuestComplaint,
  submitComplaintFeedback,
  submitComplaintClarification,
};
