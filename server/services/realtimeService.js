import { Server } from 'socket.io';
import { authenticateSession } from '../middleware/authMiddleware.js';

let io = null;
const roomOf = (userId) => `user:${userId}`;

/** Starts Socket.IO on the HTTP server. Every connection signs in with the same JWT as the API. */
export const attachRealtime = (httpServer) => {
  io = new Server(httpServer, { cors: { origin: true } });
  io.use(async (socket, next) => {
    try {
      const user = await authenticateSession(socket.handshake.auth?.token);
      socket.data.userId = user._id.toString();
      next();
    } catch (error) {
      next(new Error(error.status ? error.message : 'Unable to connect'));
    }
  });
  io.on('connection', (socket) => socket.join(roomOf(socket.data.userId)));
  return io;
};

/** Sends an event to every open tab of one user. Does nothing when nobody is connected. */
export const pushToUser = (userId, event, payload) => {
  io?.to(roomOf(userId)).emit(event, JSON.parse(JSON.stringify(payload)));
};

/** Tells a blocked user why they are being signed out and closes their connections. */
export const endLiveSessions = (userId, message) => {
  pushToUser(userId, 'account:blocked', { message });
  io?.in(roomOf(userId)).disconnectSockets(true);
};
