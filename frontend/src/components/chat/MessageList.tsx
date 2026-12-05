"use client";

import { useEffect, useRef, useState } from "react";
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
  onRetry?: () => void;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  isLoading,
  sendError,
  onRetry = () => {},
}) => {
  const lastAssistantId =
    [...messages].reverse().find((message) => message.role === "assistant")?.id;
  // AC14 sticky auto-follow: the scroll container owns the follow state.
  // `stick` starts pinned; any scroll farther than NEAR_BOTTOM_PX from the
  // live tail clears it so streaming tokens never yank a scrolled-away
  // reader back down. The jump button is the return path.
  const NEAR_BOTTOM_PX = 48;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [stick, setStick] = useState(true);
  const stickRef = useRef(true);
  const setStickState = (next: boolean) => {
    stickRef.current = next;
    setStick(next);
  };
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    setStickState(el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM_PX);
  };
  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    setStickState(true);
  };
  // Gated auto-pin: while pinned, new messages/loading renders pin to the
  // live bottom instantly (deterministic under token appends); while the
  // user is scrolled away the position is left alone.
  useEffect(() => {
    if (!stickRef.current) {
      return;
    }
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isLoading]);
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
      <div className="message-scroll" ref={scrollRef} onScroll={handleScroll}>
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
          <div
            data-testid="error-banner"
            role="alert"
            className="message-bubble error-banner"
          >
            <span>{sendError}</span>
            <button
              type="button"
              data-testid="retry-button"
              className="retry-button"
              aria-label="Retry"
              onClick={onRetry}
            >
              Retry
            </button>
          </div>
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
      {!stick && messages.length > 0 && (
        <button
          type="button"
          data-testid="jump-to-latest"
          className="jump-to-latest"
          aria-label="Jump to latest message"
          onClick={jumpToLatest}
        >
          Jump to latest ↓
        </button>
      )}
    </div>
  );
};
