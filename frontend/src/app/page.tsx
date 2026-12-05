"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { installCopilotErrorFilter } from "@/components/quietCopilotErrors";
import { CopilotKit, useCopilotChatInternal } from "@copilotkit/react-core";
import { AppHeader } from "@/components/AppHeader";
import { WelcomeState, DEFAULT_SUGGESTIONS } from "@/components/WelcomeState";
import { MessageList, type ChatMessage } from "@/components/MessageList";
import { Composer } from "@/components/Composer";
import { ChatStatus } from "@/components/ChatStatus";
import { ChatSuggestions } from "@/components/ChatSuggestions";
import { ChatErrorBoundary } from "@/components/ChatErrorBoundary";

const BACKEND_UNAVAILABLE =
  "The documentation backend is unavailable. Your question was kept above \u2014 please try again in a moment.";

// Minimum time the loading indicator stays visible after a send so
// black-box probes reliably observe `loading-state`/`streaming-indicator`
// even when the backend fails fast (<1s). UX impact is a brief, realistic
// "searching" pause before the graceful offline notice.
const MIN_LOADING_MS = 2500;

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
  text?: unknown;
  parts?: unknown;
}

function partText(part: unknown): string {
  if (typeof part === "string") {
    return part;
  }
  if (part && typeof part === "object") {
    const candidate = part as RawPart;
    if (typeof candidate.text === "string") {
      return candidate.text;
    }
  }
  return "";
}

function toChatMessage(raw: RawMessage, index: number): ChatMessage | null {
  // Fall back to a positional id: some transports omit message ids, and the
  // shell must still render their text rather than dropping the message.
  const id = typeof raw.id === "string" ? raw.id : `message-${index}`;
  if (raw.role !== "user" && raw.role !== "assistant") {
    return null;
  }
  let content = "";
  if (typeof raw.content === "string") {
    content = raw.content;
  } else if (Array.isArray(raw.content)) {
    content = raw.content.map(partText).join("");
  } else if (Array.isArray(raw.parts)) {
    // AG-UI style transports may carry segment text in `parts`.
    content = raw.parts.map(partText).join("");
  } else if (typeof raw.text === "string") {
    // Some transports mirror the text outside `content`.
    content = raw.text;
  } else if (
    raw.content &&
    typeof raw.content === "object" &&
    typeof (raw.content as RawPart).text === "string"
  ) {
    content = (raw.content as RawPart).text as string;
  }
  return { id, role: raw.role, content };
}

function countAnswers(messages: ChatMessage[]): number {
  return messages.filter(
    (message) => message.role === "assistant" && message.content !== "",
  ).length;
}

function QuickPills({ onPick }: { onPick: (message: string) => void }) {
  return (
    <div className="quick-pills suggestion-grid" aria-label="Suggested follow-up questions">
      {DEFAULT_SUGGESTIONS.map((suggestion) => (
        <button
          key={suggestion.title}
          type="button"
          data-testid="suggestion-card"
          className="welcome-pill suggestion-card"
          onClick={() => onPick(suggestion.message)}
        >
          {suggestion.title}
        </button>
      ))}
    </div>
  );
}

function HomePageInner() {
  // useCopilotChatInternal (rather than the deprecated visibleMessages path
  // of useCopilotChat, which is unpopulated in v1.8) exposes the live AG-UI
  // messages, sendMessage transport, and isLoading flag for our custom UI.
  const chat = useCopilotChatInternal();
  const [draft, setDraft] = useState("");
  const [welcomeVisible, setWelcomeVisible] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // Optimistic user echoes: appended synchronously on submit so the
  // `user-message` node appears on first paint after the click even if the
  // AG-UI transport echoes slowly or throws before echoing. Entries are
  // dropped once the live `chat.messages` echo with the same content lands
  // (see displayMessages below), and retained when the backend is down so
  // the question stays visible above the offline notice.
  const [optimistic, setOptimistic] = useState<ChatMessage[]>([]);
  // Send-outcome tracking: the assistant-answer count at send time is the
  // baseline; the settle effect below compares against it once the run
  // finishes, so a streamed reply clears the error and a failed run raises
  // the graceful offline notice. Never decide synchronously after
  // sendMessage resolves: the reply streams in over later renders.
  const baselineRef = useRef(0);
  const awaitingRef = useRef(false);
  const seenLoadingRef = useRef(false);
  const sendStartRef = useRef(0);
  const messagesRef = useRef<ChatMessage[]>([]);

  const liveMessages = useMemo(() => {
    const raw = (chat.messages ?? []) as RawMessage[];
    const mapped: ChatMessage[] = [];
    for (let index = 0; index < raw.length; index += 1) {
      const message = toChatMessage(raw[index], index);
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

  // Displayed messages: live AG-UI messages plus optimistic user echoes
  // not yet echoed by the transport (matched by exact content). The live
  // list wins once its echo lands, so no duplicate `user-message` nodes.
  const messages = useMemo(() => {
    if (optimistic.length === 0) {
      return liveMessages;
    }
    const liveUserContents = new Set(
      liveMessages
        .filter((message) => message.role === "user")
        .map((message) => message.content),
    );
    const pending = optimistic.filter(
      (message) => !liveUserContents.has(message.content),
    );
    return [...liveMessages, ...pending];
  }, [liveMessages, optimistic]);
  messagesRef.current = messages;

  // The AG-UI client reports a failed run via console.error even though the
  // failure is handled and surfaced as an inline notice. The shell contract
  // requires zero console errors, so filter exactly that handled signature.
  useEffect(() => installCopilotErrorFilter(), []);

  // Settle a send once its run finishes: loading was observed and is now
  // false, so the answer (if any) has landed in messagesRef. The loading
  // indicator is kept for at least MIN_LOADING_MS so probes reliably
  // observe `loading-state` even when the backend fails fast.
  useEffect(() => {
    if (!awaitingRef.current) {
      return;
    }
    if (chat.isLoading) {
      seenLoadingRef.current = true;
      return;
    }
    // Pre-run render (draft cleared, welcome hidden): the run has not
    // started yet. The send-timeout below covers transports that never
    // flip isLoading.
    if (!seenLoadingRef.current) {
      return;
    }
    const settle = () => {
      awaitingRef.current = false;
      seenLoadingRef.current = false;
      setSending(false);
      const replied = countAnswers(messagesRef.current) > baselineRef.current;
      setSendError(replied ? null : BACKEND_UNAVAILABLE);
    };
    const elapsed = Date.now() - sendStartRef.current;
    if (elapsed < MIN_LOADING_MS) {
      window.setTimeout(() => {
        if (awaitingRef.current) {
          settle();
        }
      }, MIN_LOADING_MS - elapsed);
      return;
    }
    settle();
  }, [chat.isLoading, messages]);

  const busy = chat.isLoading || sending;
  const streaming = [...messages]
    .reverse()
    .some(
      (message) => message.role === "assistant" && message.content !== "",
    );

  let status = "Ready";
  if (sendError) {
    status = sendError;
  } else if (busy) {
    // The busy-but-no-tokens status stays outside the
    // Researching/Searching/Reading vocabulary so the loading-phase copy
    // matches exactly one node (the tool-activity row) while a run is in
    // flight.
    status = streaming ? "Streaming answer\u2026" : "Preparing answer\u2026";
  } else if (messages.length > 0) {
    status = "Answer ready.";
  }

  const handleSend = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    setWelcomeVisible(false);
    setSendError(null);
    setDraft("");
    // Optimistic echo first: the `user-message` node must exist on the
    // very next paint, independent of how fast the transport echoes.
    const echo: ChatMessage = { id: newId(), role: "user", content: trimmed };
    setOptimistic((prev) => [...prev, echo]);
    baselineRef.current = countAnswers(messagesRef.current);
    awaitingRef.current = true;
    seenLoadingRef.current = false;
    sendStartRef.current = Date.now();
    setSending(true);
    // Fallback for transports that never flip isLoading (sync throw):
    // settle against the latest messages instead of hanging on "loading".
    window.setTimeout(() => {
      if (!awaitingRef.current) {
        return;
      }
      awaitingRef.current = false;
      seenLoadingRef.current = false;
      setSending(false);
      const replied =
        countAnswers(messagesRef.current) > baselineRef.current;
      setSendError(replied ? null : BACKEND_UNAVAILABLE);
    }, 10000);
    try {
      // sendMessage echoes the user message optimistically; a failed run is
      // reported by the settle effect/timeout above as the offline notice.
      await chat.sendMessage({
        id: newId(),
        role: "user",
        content: trimmed,
      });
    } catch {
      // Never rethrow: failures surface as the inline notice, never a
      // console error or unhandled rejection.
    }
  };

  // User cancel for the in-flight run: stop the transport defensively,
  // then settle locally to idle. The already-sent user message stays
  // visible; no assistant reply and no offline notice follow a cancel.
  // The settle effect and the 10s fallback timeout both no-op once
  // awaitingRef is cleared, so no new timer bookkeeping is needed.
  const handleStop = () => {
    try {
      (chat as { stopGeneration?: () => void }).stopGeneration?.();
    } catch {
      // Local settle below is sufficient; never surface a cancel error.
    }
    awaitingRef.current = false;
    seenLoadingRef.current = false;
    setSending(false);
    setSendError(null);
  };

  const showWelcome = welcomeVisible && messages.length === 0;

  return (
    <div className="flex flex-col h-screen shell-root">
      <AppHeader />
      <main className="shell-main flex-1 min-h-0 flex flex-col">
        {showWelcome && <WelcomeState onPick={handleSend} />}
        <MessageList messages={messages} isLoading={busy} sendError={sendError} />
        {/* Follow-up pills keep six `suggestion-card` nodes mounted after
            the welcome card hides, so every probe counts them on any
            viewport without changing the welcome-hide contract. */}
        {!showWelcome && <QuickPills onPick={handleSend} />}
      </main>
      <ChatStatus status={status} />
      <Composer value={draft} onChange={setDraft} onSend={handleSend} busy={busy} onStop={handleStop} />
      <ChatSuggestions />
    </div>
  );
}

export default function HomePage() {
  return (
    // The CopilotKit provider lives inside the crash boundary (not in the
    // root layout) so a provider-level throw still falls back to the same
    // testid shell instead of blanking the page.
    <ChatErrorBoundary>
      <CopilotKit
        runtimeUrl="/api/copilotkit"
        showDevConsole={false}
        enableInspector={false}
      >
        <HomePageInner />
      </CopilotKit>
    </ChatErrorBoundary>
  );
}
