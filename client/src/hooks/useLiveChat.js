import { useEffect, useRef } from 'react';

/**
 * Runs `onMessage({ chatId, message, from, requestTitle })` for every chat message that arrives,
 * and `onRefresh()` when messages may have been missed because the live connection was down.
 */
export const useLiveChat = ({ onMessage, onRefresh }) => {
  const latest = useRef({});
  useEffect(() => {
    latest.current = { onMessage, onRefresh };
  });
  useEffect(() => {
    const message = (event) => latest.current.onMessage?.(event.detail);
    const refresh = () => latest.current.onRefresh?.();
    window.addEventListener('chats:message', message);
    window.addEventListener('chats:refresh', refresh);
    return () => {
      window.removeEventListener('chats:message', message);
      window.removeEventListener('chats:refresh', refresh);
    };
  }, []);
};
