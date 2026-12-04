"use client";

import { useMemo, useRef, useState } from "react";
import { useCopilotChatInternal } from "@copilotkit/react-core";
import { AppHeader } from "@/components/AppHeader";
import { WelcomeState } from "@/components/WelcomeState";
import { MessageList, type ChatMessage } from "@/components/MessageList";
import { Composer } from "@/components/Composer";
import { ChatStatus } from "@/components/ChatStatus";
import { ChatSuggestions } from "@/components/ChatSuggestions";

const BACKEND_UNAVAILABLE =
  "The documentation backend is unavailable. Your question was kept above \u2014 please try again in a moment.";

function newId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

interface RawPart {
  type?: unknown;
  text?: unknown;
}

interface RawMessage {
  id?: unknown;
  role?: unknown;
  content?: unknown;
}

function partText(part: unknown): string {
  if (typeof part === "string") {
    return part;
  }
  if (part && typeof part === "object") {
    const candidate = part as RawPart;
    if (candidate.type === "text" && typeof candidate.text === "string") {
      return candidate.text;
    }
  }
  return "";
}

function toChatMessage(raw: RawMessage): ChatMessage | null {
  if (typeof raw.id !== "string") {
    return null;
  }
  if (raw.role !== "user" && raw.role !== "assistant") {
    return null;
  }
  let content = "";
  if (typeof raw.content === "string") {
    content = raw.content;
  } else if (Array.isArray(raw.content)) {
    content = raw.content.map(partText).join("");
  }
  return { id: raw.id, role: raw.role, content };
}

export default function HomePage() {
  // useCopilotChatInternal (rather than the deprecated visibleMessages path
  // of useCopilotChat, which is unpopulated in v1.8) exposes the live AG-UI
  // messages, sendMessage transport, and isLoading flag for our custom UI.
  const chat = useCopilotChatInternal();
  const [draft, setDraft] = useState("");
  const [welcomeVisible, setWelcomeVisible] = useState(true);
  const [pending, setPending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const latestRef = useRef<ChatMessage[]>([]);

  const messages = useMemo(() => {
    const raw = (chat.messages ?? []) as RawMessage[];
    const mapped: ChatMessage[] = [];
    for (const item of raw) {
      const message = toChatMessage(item);
      if (!message) {
        continue;
      }
      // Skip tool-call-only assistant messages with no text yet.
      if (message.role === "assistant" && !message.content) {
        continue;
      }
      mapped.push(message);
    }
    return mapped;
  }, [chat.messages]);
  latestRef.current = messages;

  const busy = chat.isLoading || pending;
  const streaming = [...messages]
    .reverse()
    .some(
      (message) => message.role === "assistant" && message.content !== "",
    );

  let status = "Ready";
  if (sendError) {
    status = sendError;
  } else if (busy) {
    status = streaming ? "Streaming answer\u2026" : "Searching documentation\u2026";
  } else if (messages.length > 0) {
    status = "Answer ready.";
  }

  const handleSend = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    const myId = newId();
    setWelcomeVisible(false);
    setSendError(null);
    setDraft("");
    setPending(true);
    try {
      // addMessage echoes the user message optimistically; runAgent failures
      // are reported by the runtime client, so the reply check below decides
      // whether to surface the graceful offline notice.
      await chat.sendMessage({ id: myId, role: "user", content: trimmed });
    } catch {
      // The reply check below handles transport failures deterministically.
    }
    const after = latestRef.current;
    const myIndex = after.findIndex((message) => message.id === myId);
    const replied =
      myIndex >= 0 &&
      after
        .slice(myIndex + 1)
        .some(
          (message) => message.role === "assistant" && message.content !== "",
        );
    if (!replied) {
      setSendError(BACKEND_UNAVAILABLE);
    }
    setPending(false);
  };

  return (
    <div className="flex flex-col h-screen shell-root">
      <AppHeader />
      <main className="shell-main flex-1 min-h-0 flex flex-col">
        {welcomeVisible && messages.length === 0 && (
          <WelcomeState onPick={handleSend} />
        )}
        <MessageList messages={messages} isLoading={busy} sendError={sendError} />
      </main>
      <ChatStatus status={status} />
      <Composer value={draft} onChange={setDraft} onSend={handleSend} />
      <ChatSuggestions />
    </div>
  );
}
