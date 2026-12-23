import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const DEFAULTS = { defaultBiddingDays: 7, demoWalletMaxTopup: 100000, allowGuestBrowsing: true };

const SettingsContext = createContext({ ...DEFAULTS, isLoaded: false, refreshSettings: () => {} });

/** The admin's system settings that change how the site behaves for everyone. */
export const SettingsProvider = ({ children }) => {
  const [settings, setSettings] = useState(DEFAULTS);
  const [isLoaded, setIsLoaded] = useState(false);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await api.get('/settings/public');
      if (res.data?.success) setSettings(res.data.settings);
    } catch (err) {
      console.warn('[Settings] Using defaults:', err.message);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const value = useMemo(() => ({ ...settings, isLoaded, refreshSettings }), [settings, isLoaded, refreshSettings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export const useSettings = () => useContext(SettingsContext);
