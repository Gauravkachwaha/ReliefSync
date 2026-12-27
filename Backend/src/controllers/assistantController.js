import assistantService from "../services/assistantService.js";

// Tenancy comes from the session (req.user), never from the request body.
export const postAssistantMessage = async (req, res) => {
  const data = await assistantService.sendMessage({
    ngoId: req.user.ngoId,
    userId: req.user.id,
    conversationId: req.body.conversationId ?? null,
    message: req.body.message,
  });

  res.json({ success: true, data });
};

export const getAssistantConversation = async (req, res) => {
  const data = await assistantService.getConversation({
    ngoId: req.user.ngoId,
    userId: req.user.id,
    id: req.params.id,
  });

  res.json({ success: true, data });
};
