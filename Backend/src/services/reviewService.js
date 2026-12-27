import complaintRepository from "../repositories/complaintRepository.js";
import labelEventRepository from "../repositories/labelEventRepository.js";
import { AppError } from "../utils/AppError.js";

const SEVERITY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

const severityWouldLower = (from, to) =>
  Boolean(from) && SEVERITY_RANK[to] < SEVERITY_RANK[from];

class ReviewService {
  // The spam decision is a label: what the rules and the spam model said, and what the reviewer decided.
  async recordSpamDecision({ complaint, decision, reviewerId }) {
    return await labelEventRepository.create({
      complaintId: complaint._id,
      task: "spam",
      predicted: {
        rules: complaint.ruleSpamDecision ?? null,
        ml: complaint.mlSpamClassification ?? null,
        mlConfidence: complaint.mlSpamProbability ?? null,
        mlModel: complaint.mlSpamModelName ?? null,
      },
      humanLabel: decision,
      source: "SPAM_REVIEW",
      reviewerId,
    });
  }

  // A reviewer may change the category, the severity, or both. Only a human can
  // lower severity, and it needs a written reason. The ML audit fields are never
  // touched, so the record still shows what the models said.
  async correctClassification({ complaintId, reviewerId, category, severity, reason }) {
    const complaint = await complaintRepository.findById(complaintId);

    if (!complaint) {
      throw AppError.notFound("Complaint not found");
    }

    const cleanReason = typeof reason === "string" ? reason.trim() : "";
    const changes = {};
    const labels = [];

    if (category !== undefined && category !== complaint.category) {
      changes.category = category;
      changes.finalCategorySource = "MANUAL";
      labels.push({
        task: "category",
        previousLabel: complaint.category ?? null,
        humanLabel: category,
        predicted: {
          rules: complaint.category ?? null,
          ml: complaint.mlPredictedCategory ?? null,
          mlConfidence: complaint.mlCategoryConfidence ?? null,
          mlModel: complaint.mlClassifierModelName ?? null,
        },
        reason: null,
      });
    }

    if (severity !== undefined && severity !== complaint.severity) {
      const lowering = severityWouldLower(complaint.severity, severity);

      if (lowering && !cleanReason) {
        throw AppError.badRequest("Lowering severity needs a written reason", {
          code: "VALIDATION_ERROR",
          errors: [{ path: "reason", message: "Lowering severity needs a written reason" }],
        });
      }

      changes.severity = severity;
      changes.finalSeveritySource = "MANUAL";
      if (lowering) {
        changes.severityOverrideReason = cleanReason;
      }
      labels.push({
        task: "severity",
        previousLabel: complaint.severity ?? null,
        humanLabel: severity,
        predicted: {
          rules: complaint.severity ?? null,
          ml: complaint.mlPredictedSeverity ?? null,
          mlConfidence: complaint.mlSeverityConfidence ?? null,
          mlModel: complaint.mlClassifierModelName ?? null,
        },
        reason: lowering ? cleanReason : null,
      });
    }

    if (labels.length === 0) {
      throw AppError.badRequest("The complaint already has these values");
    }

    const updated = await complaintRepository.updateClassificationIf(
      complaint._id,
      { category: complaint.category, severity: complaint.severity },
      { ...changes, classificationReviewedBy: reviewerId, classificationReviewedAt: new Date() },
    );

    // Someone else changed the classification after this reviewer loaded it.
    if (!updated) {
      throw AppError.conflict("The classification changed while you were reviewing. Reload and try again.");
    }

    for (const label of labels) {
      await labelEventRepository.create({
        complaintId: complaint._id,
        task: label.task,
        predicted: label.predicted,
        humanLabel: label.humanLabel,
        previousLabel: label.previousLabel,
        source: "CLASSIFICATION_CORRECTION",
        reason: label.reason,
        reviewerId,
      });
    }

    return updated;
  }
}

export default new ReviewService();
