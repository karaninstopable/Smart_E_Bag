import { Server } from 'socket.io';
import logger from '../utils/logger.js';

let io;

// Creates the Socket.io server on top of the existing HTTP server.
// Called once from server.js. Rooms are namespaced per shopping session
// (e.g. "session:<sessionId>") so cart updates only reach the relevant
// customer's devices and any employee monitoring that session.
export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    logger.info(`Socket connected: ${socket.id}`);

    // Client joins the room for their active shopping session so they
    // receive live RFID/cart events scoped to that session only.
    socket.on('session:join', (sessionId) => {
      socket.join(`session:${sessionId}`);
    });

    // A device screen (or simulator) listens on its pairing token's room to
    // learn instantly when a phone has scanned the QR.
    socket.on('pair:join', (token) => {
      if (typeof token === 'string' && token.length < 100) socket.join(`pair:${token}`);
    });

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
};

// Accessor used by controllers/services (e.g. RFID ingestion) to emit
// events without importing socket.io directly everywhere.
export const getIO = () => {
  if (!io) throw new Error('Socket.io not initialized. Call initSocket first.');
  return io;
};
