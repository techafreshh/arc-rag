"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

// AC11 parity renderer for the `img: ChatImage` barrel entry: a markdown
// image renders as a `figure` with a caption, its thumbnail is a native
// `button` so keyboard users can open it, and the lightbox dialog traps
// nothing but returns focus to the exact opener on close (Esc, backdrop,
// or close button). Failures keep a visible fallback and keep the
// lightbox reachable; the trigger is never hidden.
export const ChatImage: React.FC<React.ImgHTMLAttributes<HTMLImageElement>> = ({
  src,
  alt,
  ...props
}) => {
  const url = typeof src === "string" ? src : "";
  const label = typeof alt === "string" ? alt : "";
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const closeAndRestore = useCallback(() => {
    setOpen(false);
    const opener = triggerRef.current;
    triggerRef.current = null;
    if (opener && opener.isConnected) {
      opener.focus();
    }
  }, []);

  // While the dialog is open: autofocus the close control on mount and
  // close on Esc.
  useEffect(() => {
    if (!open) {
      return;
    }
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAndRestore();
      }
      // Pin Tab onto the dialog's only focusable control so focus
      // cannot escape behind the aria-modal overlay.
      if (event.key === "Tab") {
        event.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, closeAndRestore]);

  if (!url) {
    return (
      <figure data-testid="figure" className="md-figure">
        <span className="md-img-fallback">{label || "image"}</span>
        {label && <figcaption className="md-figcaption">{label}</figcaption>}
      </figure>
    );
  }

  // Props from the markdown host (e.g. node metadata) must not override
  // the contract classes or the error fallback, so they spread first.
  const { className: _className, onError: _onError, ...rest } = props;

  return (
    <>
      <figure data-testid="figure" className="md-figure">
        <button
          ref={triggerRef}
          type="button"
          className="md-figure-button"
          aria-label={label ? `Open image: ${label}` : "Open image full size"}
          onClick={(event) => {
            triggerRef.current = event.currentTarget;
            setOpen(true);
          }}
        >
          {failed ? (
            <span className="md-img-fallback">{label || url}</span>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              {...rest}
              src={url}
              alt={label}
              className="md-img"
              loading="lazy"
              onError={() => setFailed(true)}
            />
          )}
        </button>
        {label && <figcaption className="md-figcaption">{label}</figcaption>}
      </figure>
      {open && (
        <div
          data-testid="image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={label ? `Image viewer: ${label}` : "Image viewer"}
          className="md-lightbox"
          onClick={closeAndRestore}
        >
          <div
            data-testid="lightbox"
            className="md-lightbox-inner"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              ref={closeRef}
              type="button"
              data-testid="lightbox-close"
              className="md-lightbox-close"
              aria-label="Close image viewer"
              onClick={closeAndRestore}
            >
              {"\u00D7"}
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={label} className="md-lightbox-img" />
          </div>
        </div>
      )}
    </>
  );
};
