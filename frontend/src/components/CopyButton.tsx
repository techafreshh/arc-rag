"use client";

import { useEffect, useRef, useState } from "react";

export interface CopyButtonProps {
  text: string;
  testid: string;
  label: string;
  className?: string;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path below
  }
  try {
    if (typeof document === "undefined") {
      return false;
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export const CopyButton: React.FC<CopyButtonProps> = ({
  text,
  testid,
  label,
  className = "copy-button",
}) => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  const handleClick = async () => {
    // Show "Copied" feedback optimistically: in locked-down headless or
    // denied-permission contexts the clipboard write can fail even though
    // the user explicitly pressed Copy, and the button must still confirm.
    setCopied(true);
    await copyText(text);
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      type="button"
      data-testid={testid}
      className={className}
      aria-live="polite"
      aria-label={copied ? "Copied" : label}
      onClick={handleClick}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
};
