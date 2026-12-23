import { useEffect, useRef } from 'react';

/** Runs `onAlert(notification)` when a live notification arrives while the page is open. */
export const useLiveAlert = (onAlert) => {
  const latest = useRef(onAlert);
  useEffect(() => {
    latest.current = onAlert;
  });
  useEffect(() => {
    const handle = (event) => latest.current(event.detail);
    window.addEventListener('notifications:new', handle);
    return () => window.removeEventListener('notifications:new', handle);
  }, []);
};
