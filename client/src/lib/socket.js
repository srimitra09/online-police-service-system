import { io } from "socket.io-client";
import { SERVER_ORIGIN } from "./api";

let socket = null;

export const connectSocket = (token) => {
  if (!token) return null;
  if (socket) {
    socket.disconnect();
  }
  socket = io(SERVER_ORIGIN, {
    auth: { token },
    transports: ["websocket", "polling"]
  });
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
