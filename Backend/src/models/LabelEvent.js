import mongoose from "mongoose";

// A human decision recorded as a label. These feed drift monitoring and the
// eval sets. No model is trained from them.
//
// predicted.ml is the shadow classifier's label (LLM or zero-shot). The model
// name it came from is kept in predicted.mlModel.
const predictedSchema = new mongoose.Schema(
  {
    rules: { type: String, default: null, maxlength: 40 },
    ml: { type: String, default: null, maxlength: 40 },
    mlConfidence: { type: Number, default: null, min: 0, max: 1 },
    mlModel: { type: String, default: null, maxlength: 120 },
  },
  { _id: false }
);

const labelEventSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      required: true,
    },
    task: {
      type: String,
      enum: ["spam", "category", "severity"],
      required: true,
    },
    predicted: {
      type: predictedSchema,
      default: () => ({}),
    },
    humanLabel: {
      type: String,
      required: true,
      maxlength: 40,
    },
    previousLabel: {
      type: String,
      default: null,
      maxlength: 40,
    },
    source: {
      type: String,
      enum: ["SPAM_REVIEW", "CLASSIFICATION_CORRECTION"],
      required: true,
    },
    // Required when a reviewer lowers severity; stored for the audit trail.
    reason: {
      type: String,
      default: null,
      maxlength: 500,
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

labelEventSchema.index({ complaintId: 1, createdAt: -1 });
labelEventSchema.index({ task: 1, createdAt: -1 });

const LabelEvent = mongoose.models.LabelEvent || mongoose.model("LabelEvent", labelEventSchema);

export default LabelEvent;
