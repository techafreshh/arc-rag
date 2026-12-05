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

  const submit = () => {
    // While a run is in flight the composer is busy: refuse double-sends
    // so the optimistic echo stays a single `user-message` node.
    if (busy || !trimmed) {
      return;
    }
    onSend(trimmed);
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
        data-testid="composer-input"
        className="composer-input"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        aria-label="Message"
        rows={2}
      />
      <button
        type="submit"
        data-testid="send-button"
        className="composer-send"
        // aria-disabled (not the disabled attribute) keeps the Send control
        // keyboard-focusable and activated while empty so Tab reaches it and
        // screen readers still hear "dimmed"; submit() below still refuses
        // empty/whitespace-only sends, so the disabled-state contract holds.
        aria-disabled={!trimmed || busy}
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
        AI-generated answers can be wrong — verify important steps in the
        official docs.
      </p>
    </div>
    </>
  );
};
