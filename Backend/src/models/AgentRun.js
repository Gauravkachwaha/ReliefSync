import mongoose from "mongoose";

// Agent traces hold IDs, counts and labels only. Prompt and complaint text is never stored here.
const AGENT_RUN_TTL_SECONDS = 90 * 24 * 60 * 60;

const stepSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true, min: 0, max: 100 },
    kind: { type: String, enum: ["MODEL", "TOOL"], required: true },
    name: { type: String, maxlength: 64, default: "" },
    outcome: { type: String, enum: ["OK", "REJECTED", "ERROR"], default: "OK" },
    latencyMs: { type: Number, default: 0, min: 0 },
    inputTokens: { type: Number, default: 0, min: 0 },
    outputTokens: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const guardrailEventSchema = new mongoose.Schema(
  {
    rule: { type: String, maxlength: 64, required: true },
    action: { type: String, enum: ["BLOCKED_TOOL", "CLAMPED", "REJECTED_PROPOSAL"], required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const agentRunSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      default: null,
      index: true,
    },
    agentType: {
      type: String,
      required: true,
      index: true,
    },
    toolCalls: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    decisionSummary: {
      type: String,
      default: "",
    },
    retrievedDocumentIds: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["SUCCESS", "FAILED"],
      default: "SUCCESS",
    },

    // Phase 6 agent traces. Rule-based log rows keep kind RULE_LOG and leave these empty.
    kind: {
      type: String,
      enum: ["RULE_LOG", "LLM_AGENT"],
      default: "RULE_LOG",
    },
    agentName: { type: String, maxlength: 64, default: null },
    promptVersion: { type: String, maxlength: 32, default: null },
    ngoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ngo",
      default: null,
    },
    steps: { type: [stepSchema], default: [] },
    usage: {
      inputTokens: { type: Number, default: 0, min: 0 },
      outputTokens: { type: Number, default: 0, min: 0 },
      costUsd: { type: Number, default: null },
      modelCalls: { type: Number, default: 0, min: 0 },
    },
    stopReason: {
      type: String,
      enum: [
        "FINAL",
        "MAX_STEPS",
        "MAX_TOOL_CALLS",
        "TIMEOUT",
        "TOKEN_BUDGET",
        "ERROR",
        "GUARDRAIL",
        "INVALID_OUTPUT",
        null,
      ],
      default: null,
    },
    guardrailEvents: { type: [guardrailEventSchema], default: [] },
  },
  { timestamps: true }
);

// Backs the paginated list filters and the newest-first sort.
agentRunSchema.index({ createdAt: -1, _id: -1 });
agentRunSchema.index({ complaintId: 1, createdAt: -1 });
agentRunSchema.index({ status: 1, createdAt: -1 });
agentRunSchema.index({ kind: 1, agentName: 1, createdAt: -1 });
agentRunSchema.index({ ngoId: 1, createdAt: -1 }, { sparse: true });
agentRunSchema.index({ createdAt: 1 }, { expireAfterSeconds: AGENT_RUN_TTL_SECONDS });

const AgentRun = mongoose.models.AgentRun || mongoose.model("AgentRun", agentRunSchema);

export { AGENT_RUN_TTL_SECONDS };
export default AgentRun;
