import { z } from "zod";

import { objectId, text } from "./common.js";

// The request names a conversation, never an NGO or user. Unknown keys are refused.
export const assistantMessageBody = z.strictObject({
  conversationId: objectId.optional(),
  message: text(1000, { min: 1, label: "Message" }),
});

export const assistantConversationParams = z.strictObject({
  id: objectId,
});
