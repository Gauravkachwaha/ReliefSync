import { useMutation } from "@tanstack/react-query";
import { api } from "../../services/api";

// The assistant only reads. It changes no case, offer or volunteer, so nothing is invalidated.
export function useSendAssistantMessage() {
  return useMutation({
    mutationFn: ({ message, conversationId }) => api.ngo.sendAssistantMessage(message, conversationId),
  });
}
