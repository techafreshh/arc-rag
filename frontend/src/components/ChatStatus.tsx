"use client";

export interface ChatStatusProps {
  status: string;
}

export const ChatStatus: React.FC<ChatStatusProps> = ({ status }) => {
  return (
    <div
      data-testid="chat-status"
      role="status"
      aria-live="polite"
      className="chat-status"
    >
      {status}
    </div>
  );
};
