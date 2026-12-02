import mongoose from "mongoose";

const needSchema = new mongoose.Schema(
  {
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CommunityReport",
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    ngoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NGO",
      required: true,
    },
    extractedData: {
      type: Object,
      required: true,
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "completed"],
      default: "pending",
    },
  },
  { timestamps: true },
);

// Backs the paginated list filters and the newest-first sort.
needSchema.index({ ngoId: 1, createdAt: -1, _id: -1 });
needSchema.index({ ngoId: 1, status: 1, createdAt: -1 });

const Need = mongoose.model("Need", needSchema);
export default Need;
