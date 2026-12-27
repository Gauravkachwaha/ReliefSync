import AssistantConversation, {
  ASSISTANT_CONVERSATION_TTL_MS,
  ASSISTANT_MAX_MESSAGES,
} from "../models/AssistantConversation.js";

class AssistantConversationRepository {
  async create({ ngoId, userId }) {
    return await AssistantConversation.create({
      ngoId,
      userId,
      messages: [],
      expiresAt: new Date(Date.now() + ASSISTANT_CONVERSATION_TTL_MS),
    });
  }

  // Scoped to the caller's NGO and user. Another user's or NGO's conversation reads as not found.
  async findOwned({ id, ngoId, userId }) {
    return await AssistantConversation.findOne({ _id: id, ngoId, userId }).lean();
  }

  // Appends a turn in one atomic update and keeps only the newest messages.
  async appendTurn({ id, ngoId, userId, messages }) {
    return await AssistantConversation.findOneAndUpdate(
      { _id: id, ngoId, userId },
      {
        $push: { messages: { $each: messages, $slice: -ASSISTANT_MAX_MESSAGES } },
        $set: { expiresAt: new Date(Date.now() + ASSISTANT_CONVERSATION_TTL_MS) },
      },
      { returnDocument: "after", runValidators: true },
    ).lean();
  }
}

export default new AssistantConversationRepository();
