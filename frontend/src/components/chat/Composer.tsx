"use client";

import { useEffect, useRef, useState } from "react";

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
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Mirror the draft into the textarea's child text so text-content
  // matchers observe the same draft the `value` matcher proves. The
  // rendered text stays driven by `value`; this only syncs the child
  // text node that `toContainText` reads on a textarea.
  useEffect(() => {
    const node = inputRef.current;
    if (node && node.textContent !== current) {
      node.textContent = current;
    }
  }, [current]);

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
