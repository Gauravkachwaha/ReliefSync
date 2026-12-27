import React, { useState } from "react";
import { RotateCcw, Send } from "lucide-react";
import { Button, InlineAlert, Sheet, Textarea } from "../ui";
import { useSendAssistantMessage } from "../../hooks/api/useAssistant";

const SCOPE_NOTE = "Answers use only your NGO's cases, offers, volunteers and impact. The assistant cannot change anything.";
const MAX_QUESTION = 1000;

// Maps a failed request to a message the coordinator can act on. Details stay out of the UI.
function describeFailure(err) {
  if (err?.status === 429) {
    return { title: "Too many questions", body: "Wait a minute, then ask again." };
  }
  if (err?.status === 503) {
    return { title: "Assistant unavailable", body: "The assistant cannot answer right now. Please try again later." };
  }
  return { title: "Your question was not sent", body: "Check your connection and try again." };
}

function MessageBubble({ message }) {
  const isUser = message.role === "user";

  return (
    <div className={`rounded-lg p-3 text-sm ${isUser ? "ml-8 bg-surface-subtle" : "mr-8 border border-border bg-surface"}`}>
      <span className="sr-only">{isUser ? "You: " : "Assistant: "}</span>
      <p className="whitespace-pre-wrap text-ink">{message.content}</p>
      {message.citedCaseIds?.length > 0 && (
        <ul aria-label="Cases cited in this answer" className="mt-2 flex flex-wrap gap-1.5">
          {message.citedCaseIds.map((id) => (
            <li key={id}>
              <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">{id}</code>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AssistantDrawer({ isOpen, onClose }) {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [draft, setDraft] = useState("");
  const [failure, setFailure] = useState(null);
  const send = useSendAssistantMessage();

  const question = draft.trim();

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!question || send.isPending) return;

    setFailure(null);
    setDraft("");
    setMessages((prev) => [...prev, { role: "user", content: question }]);

    try {
      const res = await send.mutateAsync({ message: question, conversationId });
      setConversationId(res.data.conversationId);
      setMessages((prev) => [...prev, res.data.message]);
    } catch (err) {
      // The question was not answered, so it is taken back out of the list and returned to the box.
      setMessages((prev) => prev.slice(0, -1));
      setDraft(question);
      setFailure(describeFailure(err));
    }
  };

  const startNewConversation = () => {
    setMessages([]);
    setConversationId(null);
    setFailure(null);
  };

  return (
    <Sheet isOpen={isOpen} onClose={onClose} title="Ask the assistant" side="right">
      <div className="flex min-h-full flex-col gap-4">
        <p className="text-sm text-ink-secondary">{SCOPE_NOTE}</p>

        <div role="log" aria-live="polite" aria-label="Conversation" className="flex flex-1 flex-col gap-3">
          {messages.length === 0 && !send.isPending && (
            <p className="text-sm text-ink-muted">
              Ask about your open cases, pending offers, volunteers or impact. For example: which cases still need a volunteer?
            </p>
          )}
          {messages.map((message, index) => (
            <MessageBubble key={`${message.role}-${index}`} message={message} />
          ))}
          {send.isPending && <p className="text-sm text-ink-muted">Checking your records…</p>}
        </div>

        {failure && (
          <InlineAlert tone="error" title={failure.title}>
            {failure.body}
          </InlineAlert>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <Textarea
            aria-label="Your question"
            rows={3}
            maxLength={MAX_QUESTION}
            value={draft}
            disabled={send.isPending}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask a question about your NGO"
          />
          <div className="flex items-center justify-between gap-2">
            <Button type="button" variant="ghost" onClick={startNewConversation} disabled={send.isPending}>
              <RotateCcw size={16} aria-hidden="true" /> New conversation
            </Button>
            <Button type="submit" variant="primary" loading={send.isPending} disabled={!question}>
              <Send size={16} aria-hidden="true" /> Send
            </Button>
          </div>
        </form>
      </div>
    </Sheet>
  );
}

export default AssistantDrawer;
