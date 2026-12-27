import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

import AgentProposal from "../../src/models/AgentProposal.js";
import Complaint from "../../src/models/Complaint.js";
import Escalation from "../../src/models/Escalation.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import agentProposalService from "../../src/services/agentProposalService.js";
import { createComplaint, createNgo } from "../support/factories.js";

async function proposalFor(complaint, overrides = {}) {
  const escalation = await Escalation.create({
    complaintId: complaint._id,
    reason: "NO_ELIGIBLE_NGO",
    priority: "HIGH",
    message: "No eligible NGO is currently available.",
  });

  return AgentProposal.create({
    agentRunId: new mongoose.Types.ObjectId(),
    agentName: "escalation_triage",
    escalationId: escalation._id,
    complaintId: complaint._id,
    action: "NO_ACTION",
    targetId: null,
    severity: null,
    rationale: "Test proposal.",
    citations: [],
    confidence: 0.7,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    ...overrides,
  });
}

const approve = (proposal) =>
  agentProposalService.approve({
    proposalId: proposal._id,
    reviewerId: new mongoose.Types.ObjectId(),
  });

describe("approved triage actions", () => {
  it("MERGE_DUPLICATE marks the case as a duplicate of the target", async () => {
    const complaint = await createComplaint({ severity: "LOW", status: "NGOS_NOTIFIED" });
    const original = await createComplaint({ severity: "LOW" });
    const proposal = await proposalFor(complaint, { action: "MERGE_DUPLICATE", targetId: original._id });

    const decided = await approve(proposal);

    expect(decided).toMatchObject({ status: "APPROVED", actionOutcome: "APPLIED" });
    const updated = await Complaint.findById(complaint._id).lean();
    expect(updated.status).toBe("DUPLICATE");
    expect(String(updated.duplicateOfComplaintId)).toBe(String(original._id));
  });

  it("REQUEST_CLARIFICATION moves an open case to NEEDS_CLARIFICATION", async () => {
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED" });
    const proposal = await proposalFor(complaint, { action: "REQUEST_CLARIFICATION" });

    const decided = await approve(proposal);

    expect(decided.actionOutcome).toBe("APPLIED");
    expect((await Complaint.findById(complaint._id).lean()).status).toBe("NEEDS_CLARIFICATION");
  });

  it("RAISE_SEVERITY raises the level and records a human classification change", async () => {
    const complaint = await createComplaint({ severity: "MEDIUM", status: "NGOS_NOTIFIED" });
    const proposal = await proposalFor(complaint, { action: "RAISE_SEVERITY", severity: "HIGH" });

    const decided = await approve(proposal);

    expect(decided.actionOutcome).toBe("APPLIED");
    const updated = await Complaint.findById(complaint._id).lean();
    expect(updated.severity).toBe("HIGH");
    expect(updated.finalSeveritySource).toBe("MANUAL");
  });

  it("RAISE_SEVERITY to a lower level is refused at approval time and changes nothing", async () => {
    const complaint = await createComplaint({ severity: "HIGH", status: "NGOS_NOTIFIED" });
    const proposal = await proposalFor(complaint, { action: "RAISE_SEVERITY", severity: "LOW" });

    const decided = await approve(proposal);

    expect(decided).toMatchObject({ status: "APPROVED", actionOutcome: "NOT_APPLIED", actionReason: "SEVERITY_NOT_RAISED" });
    expect((await Complaint.findById(complaint._id).lean()).severity).toBe("HIGH");
  });

  it("MARK_SPAM_REVIEW sends a LOW case to review but never to REJECTED_AS_SPAM", async () => {
    const complaint = await createComplaint({ severity: "LOW", status: "NGOS_NOTIFIED" });
    const proposal = await proposalFor(complaint, { action: "MARK_SPAM_REVIEW" });

    const decided = await approve(proposal);

    expect(decided.actionOutcome).toBe("APPLIED");
    expect((await Complaint.findById(complaint._id).lean()).status).toBe("REVIEW_REQUIRED");
  });

  it("MARK_SPAM_REVIEW is refused for a HIGH case", async () => {
    const complaint = await createComplaint({ severity: "HIGH", status: "NGOS_NOTIFIED" });
    const proposal = await proposalFor(complaint, { action: "MARK_SPAM_REVIEW" });

    const decided = await approve(proposal);

    expect(decided).toMatchObject({ actionOutcome: "NOT_APPLIED", actionReason: "SPAM_REVIEW_REFUSED" });
    expect((await Complaint.findById(complaint._id).lean()).status).toBe("NGOS_NOTIFIED");
  });

  it("ASSIGN_NGO offers the case to a VERIFIED, eligible NGO through the offer path", async () => {
    const ngo = await createNgo({ supportedCategories: ["MEDICAL_SUPPORT"] });
    const complaint = await createComplaint({ status: "READY_FOR_ROUTING" });
    const proposal = await proposalFor(complaint, { action: "ASSIGN_NGO", targetId: ngo._id });

    const decided = await approve(proposal);

    expect(decided.actionOutcome).toBe("APPLIED");
    expect(await NgoCaseOffer.countDocuments({ complaintId: complaint._id, ngoId: ngo._id, status: "PENDING" })).toBe(1);
    expect((await Complaint.findById(complaint._id).lean()).status).toBe("NGOS_NOTIFIED");
  });

  it("ASSIGN_NGO to an NGO that is not VERIFIED returns 409 and creates no offer", async () => {
    const ngo = await createNgo({ verificationStatus: "REJECTED" });
    const complaint = await createComplaint({ status: "READY_FOR_ROUTING" });
    const proposal = await proposalFor(complaint, { action: "ASSIGN_NGO", targetId: ngo._id });

    await expect(approve(proposal)).rejects.toMatchObject({ status: 409 });
    expect(await NgoCaseOffer.countDocuments({ complaintId: complaint._id })).toBe(0);
  });

  it("REDISPATCH_WIDER is not applied to a case that is no longer routable", async () => {
    const complaint = await createComplaint({ status: "REVIEW_REQUIRED" });
    const proposal = await proposalFor(complaint, { action: "REDISPATCH_WIDER" });

    const decided = await approve(proposal);

    expect(decided).toMatchObject({ actionOutcome: "NOT_APPLIED", actionReason: "COMPLAINT_NOT_ROUTEABLE_OR_ALREADY_LOCKED" });
  });

  it("NO_ACTION changes nothing even when approved", async () => {
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED" });
    const proposal = await proposalFor(complaint, { action: "NO_ACTION" });

    const decided = await approve(proposal);

    expect(decided.actionOutcome).toBe("NOT_APPLIED");
    expect((await Complaint.findById(complaint._id).lean()).status).toBe("NGOS_NOTIFIED");
  });

  it("a rejected proposal changes nothing on the case", async () => {
    const complaint = await createComplaint({ severity: "LOW", status: "NGOS_NOTIFIED" });
    const proposal = await proposalFor(complaint, { action: "MARK_SPAM_REVIEW" });

    await agentProposalService.reject({ proposalId: proposal._id, reviewerId: new mongoose.Types.ObjectId() });

    expect((await Complaint.findById(complaint._id).lean()).status).toBe("NGOS_NOTIFIED");
    expect((await AgentProposal.findById(proposal._id).lean()).actionOutcome ?? null).toBeNull();
  });
});
