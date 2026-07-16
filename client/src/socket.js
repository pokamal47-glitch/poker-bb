import { io } from 'socket.io-client';

let socket = null;

// Di dev, server API/Socket.io jalan terpisah di port 3002.
// Di production (hosting), frontend & server disajikan dari layanan yang sama,
// jadi cukup connect ke origin saat ini (tanpa URL) - lihat VITE_SERVER_URL untuk override.
const SERVER_URL = import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? 'http://localhost:3002' : undefined);

export function connectSocket(token) {
  if (socket?.connected) return socket;
  const opts = { auth: { token } };
  // Di production SERVER_URL bisa undefined, jadi pakai "origin saat ini".
  socket = SERVER_URL ? io(SERVER_URL, opts) : io(opts);
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
