import mongoose from "mongoose";

// Server-side history for the NGO assistant. The client never sends history back: it is untrusted.
export const ASSISTANT_MAX_MESSAGES = 20;
export const ASSISTANT_CONVERSATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const assistantMessageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true, maxlength: 4000 },
    citedCaseIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const assistantConversationSchema = new mongoose.Schema(
  {
    ngoId: { type: mongoose.Schema.Types.ObjectId, ref: "NGO", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    messages: { type: [assistantMessageSchema], default: [] },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

assistantConversationSchema.index({ ngoId: 1, userId: 1, updatedAt: -1 });
// Conversations expire seven days after their last turn.
assistantConversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AssistantConversation =
  mongoose.models.AssistantConversation || mongoose.model("AssistantConversation", assistantConversationSchema);

export default AssistantConversation;
