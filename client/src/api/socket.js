import { io } from 'socket.io-client';
import { API_URL, getTokens } from './client.js';

let socket = null;

// Lazily create a single shared socket, authenticated with the access token.
export function getSocket() {
  const tokens = getTokens();
  if (!tokens?.accessToken) return null;

  if (!socket) {
    socket = io(API_URL, {
      auth: { token: tokens.accessToken },
      autoConnect: true,
    });
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
