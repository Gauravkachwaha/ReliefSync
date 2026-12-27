import mongoose from "mongoose";

import { TRIAGE_ACTIONS } from "../agents/safetyGuards.js";

// A proposal is inert until a human approves it. Approval only records the decision here.
// Phase 7 adds the action handlers that run after approval.
const agentProposalSchema = new mongoose.Schema(
  {
    agentRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AgentRun",
      required: true,
      index: true,
    },
    agentName: {
      type: String,
      enum: ["escalation_triage"],
      required: true,
    },
    escalationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Escalation",
      required: true,
    },
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      default: null,
    },
    action: {
      type: String,
      enum: TRIAGE_ACTIONS,
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    severity: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      default: null,
    },
    rationale: { type: String, maxlength: 1000, default: "" },
    citations: { type: [String], default: [] },
    confidence: { type: Number, min: 0, max: 1, required: true },

    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    expiresAt: { type: Date, required: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, maxlength: 500, default: "" },
    actionOutcome: { type: String, enum: ["APPLIED", "NOT_APPLIED"], default: null },
    actionReason: { type: String, maxlength: 64, default: null },
  },
  { timestamps: true }
);

// At most one open proposal per escalation. A second proposal waits until the first is decided.
agentProposalSchema.index(
  { escalationId: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING" } }
);
agentProposalSchema.index({ status: 1, expiresAt: 1 });
agentProposalSchema.index({ createdAt: -1, _id: -1 });

const AgentProposal = mongoose.models.AgentProposal || mongoose.model("AgentProposal", agentProposalSchema);

export default AgentProposal;
