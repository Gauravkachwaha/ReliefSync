import express from "express";
import rateLimit from "express-rate-limit";
import {
  submitGuestComplaint,
  trackGuestComplaint,
  submitComplaintFeedback,
  submitComplaintClarification,
} from "../controllers/publicComplaintController.js";
import {
  getComplaintSubmissionRateLimitConfig,
  getComplaintTrackingRateLimitConfig,
} from "../config/rateLimitConfig.js";
import validate from "../middlewares/validate.js";
import {
  clarificationBody,
  complaintIdParams,
  feedbackBody,
  submitComplaintWithCoordinates,
  trackQuery,
} from "../validators/publicComplaint.js";

const router = express.Router();

const complaintSubmissionLimiter = rateLimit({
  ...getComplaintSubmissionRateLimitConfig(),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "RATE_LIMITED",
    message:
      "Too many complaint submissions from this network. Please try again after 15 minutes.",
  },
});

const complaintTrackingLimiter = rateLimit({
  ...getComplaintTrackingRateLimitConfig(),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "RATE_LIMITED",
    message:
      "Too many tracking attempts from this network. Please try again later.",
  },
});

// No protect middleware here: these endpoints are public.
router.post("/", complaintSubmissionLimiter, validate({ body: submitComplaintWithCoordinates }), submitGuestComplaint);

router.get(
  "/:complaintId",
  complaintTrackingLimiter,
  validate({ params: complaintIdParams, query: trackQuery }),
  trackGuestComplaint,
);

router.post(
  "/:complaintId/feedback",
  complaintTrackingLimiter,
  validate({ params: complaintIdParams, body: feedbackBody }),
  submitComplaintFeedback,
);

router.post(
  "/:complaintId/clarify",
  complaintTrackingLimiter,
  validate({ params: complaintIdParams, body: clarificationBody }),
  submitComplaintClarification,
);

export default router;
