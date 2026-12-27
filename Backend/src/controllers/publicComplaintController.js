import complaintService from "../services/complaintService.js";
import { AppError } from "../utils/AppError.js";
import { trackingToken } from "../validators/publicComplaint.js";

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

const submitComplaintFeedback = async (req, res) => {
  const { token, rating, comments } = req.body;

  const data = await complaintService.submitFeedback({
    complaintId: req.params.complaintId,
    trackingToken: token,
    rating,
    comments,
  });

  res.json({
    success: true,
    message: "Feedback submitted successfully",
    data,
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
