import { io } from 'socket.io-client';

// Single shared socket instance for the whole app. Connects lazily -
// call connectSocket() once after login, then components use getSocket().
let socket;

export const connectSocket = () => {
  if (socket?.connected) return socket;
  socket = io('/', { withCredentials: true, autoConnect: true });
  return socket;
};

export const getSocket = () => {
  if (!socket) throw new Error('Socket not connected. Call connectSocket first.');
  return socket;
};
