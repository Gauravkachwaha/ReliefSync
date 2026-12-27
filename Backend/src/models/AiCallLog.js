import mongoose from "mongoose";

// Usage rows are kept for 90 days, then Mongo's TTL monitor removes them.
export const AI_CALL_LOG_TTL_SECONDS = 90 * 24 * 60 * 60;

const aiCallLogSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      default: null,
    },
    operation: {
      type: String,
      enum: ["extract", "classify"],
      required: true,
    },
    promptVersion: {
      type: String,
      default: null,
      maxlength: 40,
    },
    model: {
      type: String,
      default: null,
      maxlength: 120,
    },
    inputTokens: {
      type: Number,
      default: null,
      min: 0,
    },
    outputTokens: {
      type: Number,
      default: null,
      min: 0,
    },
    latencyMs: {
      type: Number,
      default: null,
      min: 0,
    },
    costUsd: {
      type: Number,
      default: null,
      min: 0,
    },
    // Exception class name only, never a message: messages can echo complaint text.
    fallbackReason: {
      type: String,
      default: null,
      maxlength: 80,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

aiCallLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: AI_CALL_LOG_TTL_SECONDS });
aiCallLogSchema.index({ createdAt: 1, operation: 1 });

// Reuse the compiled model when the module is evaluated again (tests reset the
// module registry, and aiService now reaches this model), instead of throwing
// OverwriteModelError.
const AiCallLog = mongoose.models.AiCallLog || mongoose.model("AiCallLog", aiCallLogSchema);

export default AiCallLog;
