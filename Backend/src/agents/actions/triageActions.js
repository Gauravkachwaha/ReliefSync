import complaintRepository from "../../repositories/complaintRepository.js";
import labelEventRepository from "../../repositories/labelEventRepository.js";
import ngoRedispatchService from "../../services/ngoRedispatchService.js";

const SEVERITY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
// Same states as ROUTABLE_COMPLAINT_STATUSES in ngoRedispatchService: nothing has been accepted yet.
const OPEN_STATES = ["READY_FOR_ROUTING", "NGOS_NOTIFIED"];

// Runs one approved proposal through the existing services. Each branch re-checks the case at
// approval time, because it may have changed since the run. Returns { applied, reason }.
// Nothing here runs without a human approval: the caller only invokes it after APPROVED.
export async function applyTriageAction(proposal, { reviewerId, now = new Date() }) {
  // A proposal without a case (complaintId is optional on the model) has nothing to apply to.
  if (!proposal.complaintId) {
    return { applied: false, reason: "NO_CASE" };
  }

  const complaintId = String(proposal.complaintId);

  switch (proposal.action) {
    case "REDISPATCH_WIDER": {
      const result = await ngoRedispatchService.dispatchNextNgoWave({
        complaintId,
        trigger: "AGENT_APPROVED",
      });
      return { applied: result.dispatched === true, reason: result.reason ?? "DISPATCHED" };
    }

    case "ASSIGN_NGO": {
      const result = await ngoRedispatchService.offerToEligibleNgo({
        complaintId,
        ngoId: String(proposal.targetId),
      });
      return { applied: result.offered, reason: result.reason ?? "OFFERED" };
    }

    case "MERGE_DUPLICATE": {
      const updated = await complaintRepository.transitionIf(complaintId, OPEN_STATES, "DUPLICATE", {
        extraFilter: { acceptedNgoId: null },
        extraSet: { duplicateOfComplaintId: proposal.targetId },
      });
      return updated ? { applied: true, reason: "MERGED" } : { applied: false, reason: "CASE_NOT_OPEN" };
    }

    case "REQUEST_CLARIFICATION": {
      const updated = await complaintRepository.transitionIf(complaintId, OPEN_STATES, "NEEDS_CLARIFICATION", {
        extraFilter: { acceptedNgoId: null },
      });
      return updated ? { applied: true, reason: "CLARIFICATION_REQUESTED" } : { applied: false, reason: "CASE_NOT_OPEN" };
    }

    case "RAISE_SEVERITY": {
      const complaint = await complaintRepository.findById(complaintId);
      if (!complaint) {
        return { applied: false, reason: "CASE_NOT_FOUND" };
      }

      // Raise only. A lower or equal level is refused here as well as in the guard.
      if ((SEVERITY_RANK[proposal.severity] ?? 0) <= (SEVERITY_RANK[complaint.severity] ?? 0)) {
        return { applied: false, reason: "SEVERITY_NOT_RAISED" };
      }

      const updated = await complaintRepository.updateClassificationIf(
        complaint._id,
        { category: complaint.category, severity: complaint.severity },
        {
          severity: proposal.severity,
          finalSeveritySource: "MANUAL",
          classificationReviewedBy: reviewerId,
          classificationReviewedAt: now,
        },
      );

      if (!updated) {
        return { applied: false, reason: "CLASSIFICATION_CHANGED" };
      }

      await labelEventRepository.create({
        complaintId: complaint._id,
        task: "severity",
        previousLabel: complaint.severity ?? null,
        humanLabel: proposal.severity,
        predicted: { rules: complaint.severity ?? null, ml: null, mlConfidence: null, mlModel: null },
        source: "CLASSIFICATION_CORRECTION",
        reason: null,
        reviewerId,
      });

      return { applied: true, reason: "SEVERITY_RAISED" };
    }

    case "MARK_SPAM_REVIEW": {
      const complaint = await complaintRepository.findById(complaintId);
      // Never for HIGH or CRITICAL cases, and never to REJECTED_AS_SPAM: a human decides that.
      if (!complaint || (SEVERITY_RANK[complaint.severity] ?? 0) >= SEVERITY_RANK.HIGH) {
        return { applied: false, reason: "SPAM_REVIEW_REFUSED" };
      }

      const updated = await complaintRepository.transitionIf(complaintId, OPEN_STATES, "REVIEW_REQUIRED", {
        extraFilter: { acceptedNgoId: null },
      });
      return updated ? { applied: true, reason: "SENT_TO_REVIEW" } : { applied: false, reason: "CASE_NOT_OPEN" };
    }

    default:
      return { applied: false, reason: "NO_ACTION" };
  }
}
