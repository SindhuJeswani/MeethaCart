import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLiveChat } from '../../hooks/useLiveChat';
import { dateAndTime } from '../../utils/dates';

const MAX_LENGTH = 1000;

/** One open chat. New messages appear by themselves. */
const ChatThread = ({ chatId }) => {
  const { user } = useAuth();
  const [thread, setThread] = useState(null); // { chat, messages, hasMore, canWrite }
  const [problem, setProblem] = useState('');
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const listRef = useRef(null);

  const markRead = useCallback(() => {
    api
      .patch(`/chats/${chatId}/read`)
      .then(() => window.dispatchEvent(new CustomEvent('chats:read')))
      .catch(() => {});
  }, [chatId]);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/chats/${chatId}`);
      setThread(res.data);
      setProblem('');
      if (res.data.chat.unread > 0) markRead();
    } catch (err) {
      setProblem(err.message);
    }
  }, [chatId, markRead]);

  useEffect(() => {
    load();
  }, [load]);

  const add = (message) =>
    setThread(
      (now) =>
        now && {
          ...now,
          messages: now.messages.some((m) => m._id === message._id) ? now.messages : [...now.messages, message]
        }
    );

  useLiveChat({
    onMessage: (event) => {
      if (event.chatId !== chatId) return;
      add(event.message);
      if (event.message.sender !== user._id) markRead();
    },
    onRefresh: load
  });

  // Stay at the newest message, but not when older ones are added above
  const newest = thread?.messages.at(-1)?._id;
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [newest]);

  const loadOlder = async () => {
    const list = listRef.current;
    const fromBottom = list.scrollHeight - list.scrollTop;
    try {
      const res = await api.get(`/chats/${chatId}?before=${thread.messages[0]._id}`);
      setThread((now) => ({ ...now, messages: [...res.data.messages, ...now.messages], hasMore: res.data.hasMore }));
      requestAnimationFrame(() => {
        list.scrollTop = list.scrollHeight - fromBottom;
      });
    } catch (err) {
      setProblem(err.message);
    }
  };

  const send = async (e) => {
    e?.preventDefault();
    if (!text.trim() || isSending) return;
    try {
      setIsSending(true);
      const res = await api.post(`/chats/${chatId}/messages`, { text });
      add(res.data.message);
      setText('');
      setProblem('');
    } catch (err) {
      setProblem(err.message);
      if (err.response?.status === 400) load();
    } finally {
      setIsSending(false);
    }
  };

  const backLink = (
    <Link to="/chats" className="md:hidden p-2 -ml-2 text-chocolate" aria-label="Back to all chats">
      <ArrowLeft className="w-5 h-5" />
    </Link>
  );

  if (!thread) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 p-6 text-sm text-bakery-600">
        <p>{problem || 'Loading...'}</p>
        {problem && (
          <Link to="/chats" className="font-semibold text-caramel hover:underline">
            See all chats
          </Link>
        )}
      </div>
    );
  }

  const { chat, messages, hasMore, canWrite } = thread;
  const requestPage = user.role === 'seller' ? '/seller/custom-requests' : '/custom-requests';

  return (
    <>
      <div className="flex items-center gap-2 px-4 h-16 border-b border-bakery-200 shrink-0">
        {backLink}
        <div className="min-w-0 flex-1">
          <h2 className="font-serif font-bold text-chocolate text-base truncate">{chat.other.name}</h2>
          <p className="text-xs text-bakery-600 truncate">About: {chat.request?.title || 'Removed request'}</p>
        </div>
        <Link to={requestPage} className="btn-row shrink-0">
          See request
        </Link>
      </div>

      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-bakery-50/60" aria-live="polite">
        {hasMore && (
          <div className="text-center">
            <button type="button" onClick={loadOlder} className="btn-row">
              Show older messages
            </button>
          </div>
        )}
        {messages.length === 0 && (
          <p className="text-sm text-bakery-600 text-center py-8">Write the first message</p>
        )}
        {messages.map((message) => {
          const isMine = message.sender === user._id;
          return (
            <div key={message._id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] sm:max-w-[70%] px-4 py-2 rounded-2xl ${
                  isMine ? 'bg-chocolate text-white' : 'bg-white border border-bakery-200 text-chocolate'
                }`}
              >
                <p className="text-sm whitespace-pre-wrap break-words" dir="auto">
                  {message.text}
                </p>
                <p className={`text-[11px] mt-1 ${isMine ? 'text-white/70' : 'text-bakery-600'}`}>
                  {dateAndTime(message.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-bakery-200 p-4 shrink-0 space-y-2">
        {problem && <p className="text-sm text-red-700">{problem}</p>}
        {canWrite ? (
          <form onSubmit={send} className="flex items-end gap-2">
            <textarea
              rows={1}
              value={text}
              maxLength={MAX_LENGTH}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Write a message"
              aria-label="Message"
              dir="auto"
              className="input-bakery resize-none"
            />
            <button type="submit" disabled={isSending || !text.trim()} className="btn-primary shrink-0">
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        ) : (
          <p className="text-sm text-bakery-600">This request is closed, so you can no longer write here.</p>
        )}
      </div>
    </>
  );
};

export default ChatThread;
