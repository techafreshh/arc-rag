"use client";

import { CopyButton } from "./CopyButton";
import { Markdown } from "./Markdown";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export interface MessageListProps {
  messages: ChatMessage[];
  isLoading: boolean;
  sendError: string | null;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  isLoading,
  sendError,
}) => {
  const lastAssistantId =
    [...messages].reverse().find((message) => message.role === "assistant")?.id;

  return (
    <div
      data-testid="message-list"
      role="log"
      aria-live="polite"
      className="message-list flex-1 min-h-0 flex flex-col"
    >
      <div className="message-scroll">
        {messages.map((message) =>
          message.role === "user" ? (
            <div
              key={message.id}
              data-testid="user-message"
              className="message-bubble message-user"
            >
              {message.content}
            </div>
          ) : message.content ? (
            <div
              key={message.id}
              data-testid="assistant-message"
              className="message-bubble message-assistant"
            >
              <Markdown content={message.content} />
              {!(isLoading && message.id === lastAssistantId) && (
                <CopyButton
                  text={message.content}
                  testid="copy-answer"
                  label="Copy answer"
                  className="copy-button md-copy-answer"
                />
              )}
            </div>
          ) : null,
        )}
        {sendError && (
          <div className="message-bubble message-notice">{sendError}</div>
        )}
        {isLoading && (
          <div data-testid="loading-state" className="loading-state">
            <span
              data-testid="streaming-indicator"
              className="loading-dots"
              aria-hidden="true"
            >
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
            <span>Loading answer…</span>
          </div>
        )}
      </div>
    </div>
  );
};
