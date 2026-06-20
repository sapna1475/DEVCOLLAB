import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { useAuthStore } from "../store/authStore";

// ─────────────────────────────────────────────
// useSocket HOOK
// Creates ONE socket connection per component that uses it, authenticated
// with the current access token. Returns a ref so the same socket instance
// persists across re-renders without reconnecting every time.
//
// Usage: const socketRef = useSocket();
//        socketRef.current.emit("join-room", { roomId });
// ─────────────────────────────────────────────
export const useSocket = () => {
  const socketRef = useRef(null);
  const accessToken = useAuthStore((state) => state.accessToken);

  useEffect(() => {
    if (!accessToken) return;

    // Connect to the Socket.io server, sending the JWT for auth
    // This token is verified server-side in socketHandler.js's authenticateSocket
    socketRef.current = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:5000", {
      auth: { token: accessToken },
      transports: ["websocket"], // skip long-polling, go straight to websocket
    });

    socketRef.current.on("connect_error", (error) => {
      console.error("Socket connection error:", error.message);
    });

    // Cleanup — disconnect when component unmounts or token changes
    return () => {
      socketRef.current?.disconnect();
    };
  }, [accessToken]);

  return socketRef;
};