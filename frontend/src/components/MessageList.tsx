"use client";

import { CopilotChat } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";
import { ChatSuggestions } from "@/components/ChatSuggestions";
import { markdownComponents } from "@/components/markdownComponents";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface MessageListProps {
  messages: ChatMessage[];
}

export const MessageList: React.FC<MessageListProps> = ({ messages }) => {
  return (
    <div
      data-testid="message-list"
      role="log"
      aria-live="polite"
      className="message-list flex-1 min-h-0 flex flex-col"
    >
      {messages.map((message, index) => (
        <div
          key={index}
          data-role={message.role}
          className={
            message.role === "user"
              ? "message-bubble message-user"
              : "message-bubble message-assistant"
          }
        >
          {message.content}
        </div>
      ))}
      <CopilotChat
        className="flex-1 min-h-0"
        labels={{
          title: "ArcGIS Documentation Guide",
          initial: "Hi! Ask me anything about ArcGIS Pro or ArcMap.",
        }}
        markdownTagRenderers={markdownComponents}
      >
        <ChatSuggestions />
      </CopilotChat>
    </div>
  );
};
