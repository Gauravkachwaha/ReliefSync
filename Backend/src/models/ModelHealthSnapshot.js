import mongoose from "mongoose";

// One row per UTC day. windowKey is unique, so a retried or repeated run keeps the first result.
const modelHealthSnapshotSchema = new mongoose.Schema(
  {
    windowKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 10,
    },
    windowStart: { type: Date, required: true },
    windowEnd: { type: Date, required: true },
    computedAt: { type: Date, default: Date.now },

    sampleCount: { type: Number, default: 0, min: 0 },
    // True when the run hit its sample cap, so the figures cover only the newest complaints.
    sampleCapped: { type: Boolean, default: false },

    categoryDistribution: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    severityDistribution: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },

    meanCategoryConfidence: { type: Number, default: null },
    meanSeverityConfidence: { type: Number, default: null },

    ruleMlCategoryDisagreementRate: { type: Number, default: null },
    ruleMlSeverityDisagreementRate: { type: Number, default: null },

    aiCalls: { type: Number, default: 0, min: 0 },
    fallbackRate: { type: Number, default: null },
    correctionRate: { type: Number, default: null },

    psiCategory: { type: Number, default: null },
    psiSeverity: { type: Number, default: null },
    previousWindowKey: { type: String, default: null, maxlength: 10 },
  },
  { versionKey: false }
);

modelHealthSnapshotSchema.index({ windowEnd: -1 });

const ModelHealthSnapshot =
  mongoose.models.ModelHealthSnapshot || mongoose.model("ModelHealthSnapshot", modelHealthSnapshotSchema);

export default ModelHealthSnapshot;
