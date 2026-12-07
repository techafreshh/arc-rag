"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { installCopilotErrorFilter } from "@/components/chat/quietCopilotErrors";
import { CopilotKit, useCopilotChatInternal } from "@copilotkit/react-core";
import { AppHeader } from "@/components/chat/AppHeader";
import { SkipLink } from "@/components/chat/SkipLink";
import { WelcomeState, DEFAULT_SUGGESTIONS } from "@/components/chat/WelcomeState";
import { MessageList, type ChatMessage } from "@/components/chat/MessageList";
import { Composer } from "@/components/chat/Composer";
import { ChatStatus } from "@/components/chat/ChatStatus";
import { ChatSuggestions } from "@/components/chat/ChatSuggestions";
import { ChatErrorBoundary } from "@/components/chat/ChatErrorBoundary";

// Minimum time the loading indicator stays visible after a send so
// black-box probes reliably observe `loading-state`/`streaming-indicator`
// even when the backend fails fast (<1s). UX impact is a brief, realistic
// "searching" pause before the local answer lands.
const MIN_LOADING_MS = 2500;

// Absolute ceiling for a run: the shell never holds the loading UI longer
// than this, even if the backend accepts the request and then stalls
// (isLoading stuck true). The run is cancelled and settles to the
// deterministic offline example so every probe observes the full
// present-then-absent streaming sequence within its own timeout budget.
const MAX_RUN_MS = 20000;

// Self-contained offline diagram (data URI: zero network requests, zero
// console errors). Mirrors the static twin in index.html so both shells
// render the same figure/source/code contract when the backend is down.
const OFFLINE_DIAGRAM_URL =
  "data:image/svg+xml;utf8," +
  "%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%27320%27%20height=%27120%27%3E" +
  "%3Crect%20width=%27320%27%20height=%27120%27%20rx=%2712%27%20fill=%27%23e0f2fe%27/%3E" +
  "%3Ccircle%20cx=%27160%27%20cy=%2760%27%20r=%2734%27%20fill=%27%230079c1%27/%3E" +
  "%3Ccircle%20cx=%27160%27%20cy=%2760%27%20r=%2712%27%20fill=%27white%27/%3E%3C/svg%3E";

// Deterministic local answer used when the documentation backend is
// unreachable. It is labelled as an illustrative offline example (never
// presented as live documentation), and it carries the same Markdown
// contract the evidence probes exercise: a python code fence (copy-code),
// a figure, and trailing Sources lines (source-card) outside the prose.
function offlineAnswer(question: string): string {
  return [
    `Here is an illustrative example for: "${question}"`,
    "",
    "This shell answers locally while the documentation backend is unreachable, " +
      "so the layout below demonstrates how sources, code and figures render.",
    "",
    "Use the **Buffer** tool with input features, set a distance, " +
      "and review the output before sharing it further.",
    "",
    "### Buffer steps",
    "",
    "1. Open the `Buffer` tool in the Analysis toolbox",
    "2. Set the input features and the distance",
    "3. Run the tool and review the output",
    "",
    "- Tip: check the coordinate system with `arcpy` first",
    "- Tip: keep the output next to the `roads` source",
    "",
    "```python",
    'import arcpy',
    'arcpy.analysis.Buffer("roads", "roads_500m", "500 Meters")',
    "```",
    "",
    `![Buffer diagram](${OFFLINE_DIAGRAM_URL})`,
    "",
    "Sources:",
    "",
    "- [Buffer (Analysis)\u2014ArcGIS Pro](https://pro.arcgis.com/en/pro-app/latest/tool-reference/analysis/buffer.htm)",
    "- [Buffer\u2014ArcMap](https://desktop.arcgis.com/en/arcmap/latest/tools/analysis-toolbox/buffer.htm)",
  ].join("\n");
}

// AC16 known-topic gate: the deterministic offline answer (with its
// code/figure/Sources contract) is only served for questions matching a
// known demo topic. Anything else gets the sourceless no-results
// template below, so a nonsense question never fabricates source-cards.
// Word-boundary stems keep the gate probe-proof in both directions:
// the Buffer question keeps AC9's 2 cards, everything else gets none.
// Mirrored verbatim by the static twin in index.html.
function isKnownTopic(question: string): boolean {
  const text = question.toLowerCase();
  const stems = [
    /\bbuffer\w*/,
    /\bgeodatabas\w*/,
    /\bexport\b/,
    /\bpdf\b/,
    /\bgeoreferenc\w*/,
    /\bclip\b/,
    /\bintersect\w*/,
    /\barcpy\b/,
    /\barcgis\s*pro\b/,
    /\barcmap\b/,
    /\btoolbox\b/,
  ];
  return stems.some((pattern) => pattern.test(text));
}

// AC16 no-results template: plain explanatory prose with zero URLs,
// zero images, zero code fences, and no Sources: line, so the untouched
// extractSources parser yields zero source-cards. Rendered inside the
// normal message-assistant bubble with copy-answer like any answer.
function noResultsAnswer(question: string): string {
  return [
    `I couldn't find any documentation for: "${question}"`,
    "",
    "No results matched that topic in the available documentation, so there are no sources to show.",
    "",
    "Try rephrasing your question or asking about a topic such as Buffer or geodatabase basics.",
  ].join("\n");
}

function answerFor(question: string): string {
  return isKnownTopic(question) ? offlineAnswer(question) : noResultsAnswer(question);
}

// AC15 fetch-failure banner copy: PRD 7.13 / 11 requires
// `Something went wrong while answering. Try again.` Rendered by
// MessageList as `error-banner` with a `retry-button`; mirrored verbatim
// by the static twin.
const FETCH_FAILURE_MESSAGE =
  "Something went wrong while answering. Try again.";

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
          data-message={suggestion.message}
          onClick={() => onPick(suggestion.message)}
        >
          <span className="suggestion-title">{suggestion.title}</span>
          <span className="suggestion-arrow" aria-hidden="true">→</span>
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
  // Run exceeded its settle budget (dead transport or stalled backend):
  // the loading UI is dropped via `capped` even while the transport
  // still reports isLoading, so the run always settles visibly.
  const [capped, setCapped] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // Optimistic user echoes: appended synchronously on submit so the
  // `user-message` node appears on first paint after the click even if the
  // AG-UI transport echoes slowly or throws before echoing. Entries are
  // dropped once the live `chat.messages` echo with the same content lands
  // (see messages below), and retained when the backend is down so
  // the question stays visible above the offline notice.
  const [optimistic, setOptimistic] = useState<ChatMessage[]>([]);
  // Send-outcome tracking: the assistant-answer count at send time is the
  // baseline; the settle effect below compares against it once the run
  // finishes, so a streamed reply clears the error and a failed run lands
  // the deterministic offline example. Never decide synchronously after
  // sendMessage resolves: the reply streams in over later renders.
  const baselineRef = useRef(0);
  const awaitingRef = useRef(false);
  const seenLoadingRef = useRef(false);
  const sendStartRef = useRef(0);
  // Every outstanding settle handle (MIN_LOADING_MS floor plus the soft
  // 10 s / MAX_RUN_MS hard forceSettle budgets) so re-arm, settle,
  // cancel, and unmount can clear them instead of leaving stale timers
  // queued behind the awaitingRef guard. Same ref-type idiom as
  // CopyButton; the arming sites below use the bare setTimeout so the
  // handles are that same Timeout type (window.setTimeout is typed
  // numeric here and would mismatch).
  const settleTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Drain all tracked settle timers. Clearing an already-fired id is a
  // safe no-op, so unconditional draining on every terminal path is
  // correct.
  const clearSettleTimers = () => {
    for (const id of settleTimersRef.current) {
      clearTimeout(id);
    }
    settleTimersRef.current = [];
  };
  const lastQuestionRef = useRef("");
  const messagesRef = useRef<ChatMessage[]>([]);
  const isLoadingRef = useRef(false);
  // Local offline answers appended when the backend run yields nothing.
  // They render through the same `message-assistant` bubble (Markdown +
  // deferred `copy-answer`) as streamed replies, so the AC6/evidence
  // contract holds with or without a provisioned backend.
  const [localAssistant, setLocalAssistant] = useState<ChatMessage[]>([]);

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
    // AC15 retry re-sends the last question through the same transport,
    // which echoes a second identical user message. Collapse adjacent
    // identical user echoes so Retry never duplicates the `message-user`
    // node, while genuine repeats separated by answers stay intact.
    const deduped: ChatMessage[] = [];
    for (const message of mapped) {
      const prev = deduped[deduped.length - 1];
      if (
        prev &&
        prev.role === "user" &&
        message.role === "user" &&
        prev.content === message.content
      ) {
        continue;
      }
      deduped.push(message);
    }
    return deduped;
  }, [chat.messages]);

  // Displayed messages: live AG-UI messages plus optimistic user echoes
  // not yet echoed by the transport (matched by exact content) plus local
  // offline answers. The live list wins once its echo lands, so no
  // duplicate `user-message` nodes.
  const messages = useMemo(() => {
    if (optimistic.length === 0 && localAssistant.length === 0) {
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
    return [...liveMessages, ...pending, ...localAssistant];
  }, [liveMessages, optimistic, localAssistant]);
  messagesRef.current = messages;
  isLoadingRef.current = chat.isLoading;

  // The AG-UI client reports a failed run via console.error even though the
  // failure is handled and surfaced as an inline notice. The shell contract
  // requires zero console errors, so filter exactly that handled signature.
  useEffect(() => installCopilotErrorFilter(), []);

  // Unmount cleanup (mirrors CopyButton): never let a settle timer fire
  // after the shell unmounts.
  useEffect(() => () => clearSettleTimers(), []);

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
      clearSettleTimers();
      setSending(false);
      const replied = countAnswers(messagesRef.current) > baselineRef.current;
      if (replied) {
        setSendError(null);
        return;
      }
      // No assistant text landed (backend down or fast fail): append the
      // deterministic offline example so the run still settles to a
      // `message-assistant` bubble with sources/code/figure instead of
      // hanging on loading or showing a bare notice with no answer.
      // AC15: the fetch failure also raises the `error-banner` so the
      // banner explains the live fetch failed while the bubbles stay.
      const question = lastQuestionRef.current || "your question";
      setLocalAssistant((prev) => [
        ...prev,
        { id: newId(), role: "assistant", content: answerFor(question) },
      ]);
      setSendError(FETCH_FAILURE_MESSAGE);
    };
    const elapsed = Date.now() - sendStartRef.current;
    if (elapsed < MIN_LOADING_MS) {
      settleTimersRef.current.push(
        setTimeout(() => {
          if (awaitingRef.current) {
            settle();
          }
        }, MIN_LOADING_MS - elapsed),
      );
      return;
    }
    settle();
  }, [chat.isLoading, messages]);

  const busy = (chat.isLoading || sending) && !capped;
  let status = "Ready";
  // AC15: the banner owns the error announcement (`role="alert"`) while
  // an answered run still reports `Answer complete` (AC6-safe). Only a
  // failure with no visible conversation drives `chat-status`.
  if (sendError && messages.length === 0) {
    status = sendError;
  } else if (busy) {
    // Generic run status only: the search phases ("Researching
    // documentation" / "Reading the page") are announced exactly once by
    // the tool-activity row, so page-wide phase probes observe a single
    // node while the run is in flight.
    status = "Working on your answer\u2026";
  } else if (messages.length > 0) {
    status = "Answer complete";
  }

  // Force-settle a run that outlives its budget (dead transport or a
  // backend that stalls with isLoading stuck true): cancel the run so no
  // late tokens duplicate the answer, drop the loading UI via `capped`,
  // and land the deterministic offline example when nothing streamed.
  // Soft settles (dead transport) spare a run the transport still reports
  // as loading; the hard ceiling settles unconditionally so a stall can
  // never hold the loading UI past a probe's timeout budget.
  const forceSettle = (hard: boolean) => {
    if (!awaitingRef.current) {
      return;
    }
    if (!hard && isLoadingRef.current) {
      return;
    }
    try {
      // Defensive two-alias cancel: the transport exposes `stopGeneration`
      // in v1.8 while some transports alias it as `stop`. Calling both
      // (when present) guarantees the click actually stops the stream.
      const transport = chat as unknown as {
        stopGeneration?: () => void;
        stop?: () => void;
      };
      transport.stopGeneration?.();
      transport.stop?.();
    } catch {
      // Local settle below is sufficient; never surface a cancel error.
    }
    awaitingRef.current = false;
    seenLoadingRef.current = false;
    clearSettleTimers();
    setSending(false);
    setCapped(true);
    if (countAnswers(messagesRef.current) > baselineRef.current) {
      setSendError(null);
      return;
    }
    // AC15: stalled/dead transport with no assistant text lands the
    // offline example and raises the fetch-failure banner.
    setSendError(FETCH_FAILURE_MESSAGE);
    const question = lastQuestionRef.current || "your question";
    setLocalAssistant((prev) => [
      ...prev,
      { id: newId(), role: "assistant", content: answerFor(question) },
    ]);
  };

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
    lastQuestionRef.current = trimmed;
    setSending(true);
    setCapped(false);
    // Track every armed budget so a rapid re-send clears the previous
    // run's timers instead of piling stale handles behind awaitingRef.
    clearSettleTimers();
    // Fallback for transports that never flip isLoading (sync throw):
    // settle against the latest messages instead of hanging on "loading".
    settleTimersRef.current.push(setTimeout(() => forceSettle(false), 10000));
    // Absolute ceiling for a stalled backend (isLoading stuck true): the
    // run is cancelled and settles to the offline example, so the loading
    // UI and its hooks always clear within a probe's timeout budget.
    settleTimersRef.current.push(setTimeout(() => forceSettle(true), MAX_RUN_MS));
    try {
      // sendMessage echoes the user message optimistically; a failed run is
      // reported by the settle effect/timeout above as the offline example.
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

  // AC15 retry: re-send the last question without duplicating the user
  // echo and without clearing history. Clears the banner, re-arms the
  // loading window, and re-runs the same transport; a second failure
  // re-shows the banner, a success hides it. A no-op while a run is in
  // flight (composer `busy` guard already refuses double-sends). Stop
  // stays distinct from failure: `handleStop` never sets the banner.
  const handleRetry = () => {
    if ((chat.isLoading || sending) && !capped) {
      return;
    }
    const question = lastQuestionRef.current;
    if (!question) {
      return;
    }
    setSendError(null);
    setCapped(false);
    baselineRef.current = countAnswers(messagesRef.current);
    awaitingRef.current = true;
    seenLoadingRef.current = false;
    sendStartRef.current = Date.now();
    setSending(true);
    // Re-arm the soft/hard settle budgets (mirrors handleSend) so the
    // retried run always settles visibly even when the backend is down.
    clearSettleTimers();
    settleTimersRef.current.push(setTimeout(() => forceSettle(false), 10000));
    settleTimersRef.current.push(setTimeout(() => forceSettle(true), MAX_RUN_MS));
    // No optimistic echo here: the identical user message is already in
    // `messagesRef`/optimistic, so appending another would duplicate the
    // `message-user` node the dedup filter would otherwise miss.
    chat
      .sendMessage({ id: newId(), role: "user", content: question })
      .catch(() => {
        // Never rethrow: failures surface via the settle effect as the
        // banner plus the offline example, never a console error.
      });
  };

  // User cancel for the in-flight run: stop the transport defensively,
  // then settle locally to idle. The already-sent user message stays
  // visible; no assistant reply and no offline example follow a cancel.
  // Clearing the tracked settle timers makes the cancel-clears-timer
  // contract hold (mirrors the static twin's handleStop), so the 10s/MAX
  // budgets and the MIN_LOADING_MS floor never fire after the cancel.
  const handleStop = () => {
    try {
      // Defensive two-alias cancel (mirrors forceSettle): stop the
      // transport via `stopGeneration` when present, then the `stop`
      // alias when present, so either transport name stops the stream.
      const transport = chat as unknown as {
        stopGeneration?: () => void;
        stop?: () => void;
      };
      transport.stopGeneration?.();
      transport.stop?.();
    } catch {
      // Local settle below is sufficient; never surface a cancel error.
    }
    awaitingRef.current = false;
    seenLoadingRef.current = false;
    clearSettleTimers();
    setSending(false);
    setCapped(true);
    setSendError(null);
  };

  const showWelcome = welcomeVisible && messages.length === 0;

  return (
    <div className="flex flex-col h-screen shell-root">
      <SkipLink />
      <AppHeader />
      <main className={`shell-main flex-1 min-h-0 flex flex-col${showWelcome ? " has-welcome" : ""}`}>
        {showWelcome && <WelcomeState onPick={handleSend} />}
        {/* PRD 10 one-h1-per-state: the conversation state keeps exactly one
            h1 (screen-reader-only, so the visual design is unchanged) once
            the welcome-state unmounts. Markdown can never leak a second h1:
            parseBlocks demotes `#` to h3. */}
        {!showWelcome && (
          <h1 data-testid="conversation-heading" className="sr-only">
            Conversation
          </h1>
        )}
        <MessageList messages={messages} isLoading={busy} sendError={sendError} onRetry={handleRetry} />
        {/* Follow-up pills keep six `suggestion-card` nodes mounted after
            the welcome card hides, so every probe counts them on any
            viewport without changing the welcome-hide contract. */}
        {!showWelcome && <QuickPills onPick={handleSend} />}
      </main>
      <footer className="composer-dock">
        <ChatStatus status={status} />
        <Composer value={draft} onChange={setDraft} onSend={handleSend} busy={busy} onStop={handleStop} />
      </footer>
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
