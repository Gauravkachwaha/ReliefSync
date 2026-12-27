import { answerNgoQuestion } from "../agents/ngoOpsAssistant.js";
import { getAgentConfig } from "../config/agentConfig.js";
import assistantConversationRepository from "../repositories/assistantConversationRepository.js";
import { AppError, ERROR_CODES } from "../utils/AppError.js";

// One error for every reason the assistant cannot answer: switched off, out of budget, or an answer
// that failed verification. The client shows the same message in each case.
function assistantUnavailable() {
  return new AppError(503, "The assistant is unavailable right now. Please try again later.", {
    code: ERROR_CODES.DEPENDENCY_UNAVAILABLE,
  });
}

function toMessageView(message) {
  return {
    role: message.role,
    content: message.content,
    citedCaseIds: (message.citedCaseIds ?? []).map(String),
    createdAt: message.createdAt,
  };
}

class AssistantService {
  // A turn is stored only after a verified answer. A failed turn leaves the conversation unchanged,
  // and a new conversation is created only when there is an answer to keep.
  async sendMessage({ ngoId, userId, conversationId = null, message }) {
    if (!getAgentConfig().assistantEnabled) {
      throw assistantUnavailable();
    }

    let conversation = null;
    if (conversationId) {
      conversation = await assistantConversationRepository.findOwned({ id: conversationId, ngoId, userId });
      if (!conversation) {
        throw AppError.notFound("Conversation was not found");
      }
    }

    const answer = await answerNgoQuestion({
      ngoId,
      userId,
      history: conversation?.messages ?? [],
      question: message,
    });
    if (answer.status !== "ANSWERED") {
      throw assistantUnavailable();
    }

    const now = new Date();
    const assistantMessage = {
      role: "assistant",
      content: answer.answer,
      citedCaseIds: answer.citedCaseIds,
      createdAt: now,
    };

    if (!conversation) {
      conversation = await assistantConversationRepository.create({ ngoId, userId });
    }

    const saved = await assistantConversationRepository.appendTurn({
      id: conversation._id,
      ngoId,
      userId,
      messages: [{ role: "user", content: message, createdAt: now }, assistantMessage],
    });
    if (!saved) {
      throw AppError.notFound("Conversation was not found");
    }

    return {
      conversationId: String(saved._id),
      message: toMessageView(assistantMessage),
    };
  }

  async getConversation({ ngoId, userId, id }) {
    const conversation = await assistantConversationRepository.findOwned({ id, ngoId, userId });
    if (!conversation) {
      throw AppError.notFound("Conversation was not found");
    }

    return {
      conversationId: String(conversation._id),
      messages: conversation.messages.map(toMessageView),
    };
  }
}

export default new AssistantService();
