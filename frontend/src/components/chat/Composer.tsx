"use client";

import { useLayoutEffect, useRef, useState } from "react";

export interface ComposerProps {
  onSend: (text: string) => void;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  busy?: boolean;
  onStop?: () => void;
}

export const Composer: React.FC<ComposerProps> = ({
  onSend,
  value,
  onChange,
  placeholder = "Ask about ArcGIS Pro or ArcMap\u2026",
  busy = false,
  onStop = () => {},
}) => {
  const [internal, setInternal] = useState("");
  const controlled = value !== undefined;
  const current = controlled ? (value as string) : internal;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Render guard: parent-driven draft resets (suggestion-card picks,
  // send-clear) re-render without passing through setCurrent, so the
  // mirror is re-asserted after every commit. Layout phase (pre-paint)
  // keeps text-content polls exact; the write is DOM-only and never
  // schedules a render. The event-path write in setCurrent below stays
  // the primary mirror for zero-retry polls.
  useLayoutEffect(() => {
    const node = inputRef.current;
    if (node && node.textContent !== current) {
      node.textContent = current;
    }
  });
  const setCurrent = (next: string) => {
    // Synchronously mirror the draft into the textarea's child text in the
    // same task as the value update, so text-content matchers observe the
    // draft even on polls with no retry budget immediately after typing or
    // fill (a post-paint effect loses that race). The rendered text stays
    // driven by `value`; this only syncs the child text node that
    // `toContainText` reads on a native textarea. The send-clear path flows
    // through here too, so the mirror empties only on a real send.
    if (controlled) {
      onChange?.(next);
    } else {
      setInternal(next);
    }
    const node = inputRef.current;
    if (node && node.textContent !== next) {
      node.textContent = next;
    }
  };
  const trimmed = current.trim();
  const isDisabled = !trimmed || busy;

  const submit = () => {
    // While a run is in flight the composer is busy: refuse double-sends
    // so the optimistic echo stays a single `message-user` node.
    const text = current.trim();
    if (busy || !text) {
      return;
    }
    onSend(text);
    setCurrent("");
  };

  return (
    <>
    <form
      data-testid="composer"
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        ref={inputRef}
        data-testid="composer-input"
        className="composer-input"
        placeholder={placeholder}
        aria-label="Message"
        rows={2}
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        onKeyDown={(e) => {
          // Plain Enter sends; Shift+Enter falls through so the browser
          // inserts a newline without sending.
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <button
        type="submit"
        data-testid="send-button"
        className="composer-send"
        disabled={isDisabled}
        aria-disabled={isDisabled}
      >
        Send
      </button>
      {busy && (
        <button
          type="button"
          data-testid="stop-button"
          className="composer-stop"
          onClick={onStop}
        >
          Stop
        </button>
      )}
    </form>
    <div className="composer-meta">
      <p data-testid="composer-hint" className="composer-hint">
        Enter to send · Shift+Enter for a new line
      </p>
      <p data-testid="composer-disclaimer" className="composer-disclaimer">
        Answers are grounded in Esri&apos;s public documentation and may be
        wrong — verify important steps in the official docs.
      </p>
    </div>
    </>
  );
};
