import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import api from '../services/api';
import { useLiveChat } from '../hooks/useLiveChat';
import { useAuth } from '../context/AuthContext';
import { shortDate } from '../utils/dates';
import ChatThread from '../components/chat/ChatThread';

/** All chats on the left, the open one on the right. On a phone only one of the two is shown. */
const ChatsPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const [chats, setChats] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/chats');
      setChats(res.data.chats);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener('chats:read', load);
    return () => window.removeEventListener('chats:read', load);
  }, [load]);
  useLiveChat({ onMessage: load, onRefresh: load });

  return (
    <div className="page-container py-8 space-y-6">
      <div className={`page-head ${id ? 'hidden md:flex' : ''}`}>
        <div>
          <h1 className="page-title">Chats</h1>
          <p className="text-sm text-bakery-600 mt-1">
            {user?.role === 'seller' ? 'Talk to buyers about their requests' : 'Talk to bakers about your requests'}
          </p>
        </div>
      </div>

      <div className="card-bakery overflow-hidden grid md:grid-cols-[18rem_1fr] h-[calc(100dvh-14rem)] min-h-[28rem]">
        <div className={`min-h-0 overflow-y-auto md:border-r border-bakery-200 ${id ? 'hidden md:block' : ''}`}>
          {error && <p className="p-4 text-sm text-red-700">{error}</p>}
          {!chats && !error && <p className="p-4 text-sm text-bakery-600">Loading...</p>}
          {chats?.length === 0 && (
            <p className="p-4 text-sm text-bakery-600">
              No chats yet. Open one with the Chat button on a request.
            </p>
          )}
          {chats?.map((chat) => (
            <Link
              key={chat._id}
              to={`/chats/${chat._id}`}
              className={`block px-4 py-3 border-b border-bakery-100 transition-colors ${
                chat._id === id ? 'bg-[#EEF0F6]' : 'hover:bg-bakery-50'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-chocolate truncate">{chat.other.name}</span>
                <span className="text-xs text-bakery-600 whitespace-nowrap">{shortDate(chat.lastMessageAt)}</span>
              </span>
              <span className="block text-xs text-bakery-600 truncate mt-0.5">{chat.request?.title}</span>
              <span className="flex items-center justify-between gap-2 mt-1">
                <span className={`text-sm truncate ${chat.unread ? 'font-semibold text-chocolate' : 'text-bakery-600'}`}>
                  {chat.lastMessage}
                </span>
                {chat.unread > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-rose-600 text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                    {chat.unread}
                  </span>
                )}
              </span>
            </Link>
          ))}
        </div>

        <div className={`min-h-0 min-w-0 flex-col ${id ? 'flex' : 'hidden md:flex'}`}>
          {id ? (
            <ChatThread key={id} chatId={id} />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-sm text-bakery-600">
              <MessageCircle className="w-8 h-8 text-bakery-300" />
              <p>Choose a chat to read it</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatsPage;
