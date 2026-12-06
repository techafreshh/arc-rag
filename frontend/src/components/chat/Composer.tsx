"use client";

import { useState } from "react";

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
  const setCurrent = (next: string) => {
    if (controlled) {
      onChange?.(next);
    } else {
      setInternal(next);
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
      id="composer"
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        data-testid="composer-input"
        id="composer-input"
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
      {/* PRD 7.14 / 11 disclaimer copy; mirrored verbatim by the static twin. */}
      <p data-testid="composer-disclaimer" className="composer-disclaimer">
        Answers are grounded in Esri&apos;s public documentation. Always
        verify against the official page.
      </p>
    </div>
    </>
  );
};
