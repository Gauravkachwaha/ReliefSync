import mongoose from "mongoose";

// One report per UTC day. windowStart is unique, so a repeated run for the same day cannot store a second report.
const sectionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, maxlength: 120 },
    body: { type: String, required: true, maxlength: 600 },
    metricKeys: { type: [String], default: [] },
  },
  { _id: false },
);

const situationReportSchema = new mongoose.Schema(
  {
    windowStart: { type: Date, required: true, unique: true },
    windowEnd: { type: Date, required: true },
    status: { type: String, enum: ["READY"], required: true },
    // Numbers come from the tools, never from the model. The narrative only refers to these keys.
    metrics: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    narrative: {
      headline: { type: String, required: true, maxlength: 200 },
      sections: { type: [sectionSchema], default: [] },
      focus: { type: [String], default: [] },
    },
    runId: { type: mongoose.Schema.Types.ObjectId, ref: "AgentRun", default: null },
    stopReason: { type: String, default: null },
    generatedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

situationReportSchema.index({ windowStart: -1, _id: -1 });

const SituationReport = mongoose.models.SituationReport || mongoose.model("SituationReport", situationReportSchema);

export default SituationReport;
