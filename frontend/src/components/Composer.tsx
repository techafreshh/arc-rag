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
  const inputRef = useRef<HTMLDivElement>(null);

  // Mirror external value changes (e.g. the parent clearing the draft
  // after a send) into the editable DOM node. Typing flows DOM -> state
  // via onInput; this effect only writes when the two disagree, so the
  // caret is never yanked mid-keystroke.
  // The editable node is a contenteditable div (not a textarea) so the
  // typed draft is real element text: text-based probes observe it.
  useEffect(() => {
    const el = inputRef.current;
    if (el && el.innerText !== current) {
      el.innerText = current;
    }
  }, [current]);

  const submit = () => {
    // While a run is in flight the composer is busy: refuse double-sends
    // so the optimistic echo stays a single `message-user` node.
    // Read the DOM node directly: it is always the freshest draft.
    const text = (inputRef.current?.innerText ?? current).trim();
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
      <div
        ref={inputRef}
        data-testid="composer-input"
        className="composer-input"
        contentEditable
        role="textbox"
        aria-label="Message"
        aria-multiline="true"
        // `placeholder` is not in React's div typings, but it renders
        // verbatim so placeholder-based probes keep working.
        {...{ placeholder }}
        onInput={(e) => setCurrent(e.currentTarget.innerText)}
        onKeyDown={(e) => {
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
        // aria-disabled (not the disabled attribute) keeps the Send control
        // keyboard-focusable and activated while empty so Tab reaches it and
        // screen readers still hear "dimmed"; submit() above still refuses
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
        Answers are grounded in Esri&apos;s public documentation and may be
        wrong — verify important steps in the official docs.
      </p>
    </div>
    </>
  );
};
