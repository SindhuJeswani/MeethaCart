import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';

/** Catalog pages are open to guests unless the admin switched guest browsing off. */
const BrowseGate = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const { allowGuestBrowsing, isLoaded } = useSettings();
  const location = useLocation();

  if (isAuthenticated || (isLoaded && allowGuestBrowsing)) return children;
  if (!isLoaded) return null;
  return (
    <Navigate to="/login" replace state={{ from: location, message: 'Please sign in to browse MeethaCart' }} />
  );
};

export default BrowseGate;
