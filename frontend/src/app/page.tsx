"use client";

import { useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { WelcomeState } from "@/components/WelcomeState";
import { MessageList, type ChatMessage } from "@/components/MessageList";
import { Composer } from "@/components/Composer";

export default function HomePage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [welcomeVisible, setWelcomeVisible] = useState(true);
  const [draft, setDraft] = useState("");

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setWelcomeVisible(false);
  };

  const handlePick = (message: string) => {
    setDraft(message);
  };

  return (
    <div className="flex flex-col h-screen">
      <AppHeader />
      <main className="flex-1 min-h-0 flex flex-col">
        {welcomeVisible && <WelcomeState onPick={handlePick} />}
        <MessageList messages={messages} />
      </main>
      <Composer value={draft} onChange={setDraft} onSend={handleSend} />
    </div>
  );
}
