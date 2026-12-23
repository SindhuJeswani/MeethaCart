import React from 'react';
import { MessageCircle } from 'lucide-react';

const ChatButton = ({ unread = 0, onClick, className = 'btn-secondary' }) => (
  <button
    type="button"
    onClick={onClick}
    className={className}
    aria-label={unread > 0 ? `Chat, ${unread} new` : undefined}
  >
    <MessageCircle className="w-4 h-4 shrink-0" />
    <span>Chat{unread > 0 ? ` (${unread})` : ''}</span>
  </button>
);

export default ChatButton;
