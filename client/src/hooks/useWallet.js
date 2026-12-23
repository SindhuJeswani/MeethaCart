import { useEffect, useState } from 'react';
import api from '../services/api';

/** The signed-in buyer's money and points, or null until they are loaded. The server checks both again. */
export const useWallet = (active = true) => {
  const [wallet, setWallet] = useState(null);
  useEffect(() => {
    if (!active) return undefined;
    let current = true;
    api
      .get('/wallet')
      .then((res) => current && setWallet(res.data.wallet))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [active]);
  return wallet;
};
