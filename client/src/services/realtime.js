import { io } from 'socket.io-client';
import { API_ORIGIN } from '../utils/imageUrl';

/** Opens the live connection of the signed-in user. Call .disconnect() on it when leaving. */
export const connectLiveUpdates = (token) =>
  io(API_ORIGIN || window.location.origin, { auth: { token } });
