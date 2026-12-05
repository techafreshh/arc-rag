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
  // AC5 tool-activity phase: presentational only, driven by isLoading and the
  // partial answer already in `messages` (no AG-UI tool-event dependency so
  // the row stays visible on the fast-fail/offline path too).
  const hasPartialAnswer = messages.some(
    (message) => message.role === "assistant" && message.content !== "",
  );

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
              data-testid="message-user"
              className="message-bubble message-user"
            >
              <div data-testid="user-message" className="message-user-text">
                {message.content}
              </div>
            </div>
          ) : message.content ? (
            <div
              key={message.id}
              data-testid="message-assistant"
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
            <div
              data-testid="tool-activity"
              className="tool-activity"
              role="status"
            >
              {hasPartialAnswer
                ? "Reading the page…"
                : "Searching documentation…"}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
