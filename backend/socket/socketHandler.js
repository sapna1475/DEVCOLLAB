import jwt from "jsonwebtoken";
import Room from "../models/Room.js";
import Code from "../models/Code.js";

// ─────────────────────────────────────────────
// CONNECTED USERS MAP
// Tracks all active socket connections in memory
// Structure: { socketId → { userId, name, avatar, roomId } }
// Used to show who's online, display cursors, and clean up on disconnect
// This resets when the server restarts (use Redis for persistence if needed)
// ─────────────────────────────────────────────
const connectedUsers = new Map();

// ─────────────────────────────────────────────
// SOCKET AUTHENTICATION MIDDLEWARE
// Runs before any socket event is processed
// Verifies the JWT token sent during socket handshake
// If invalid → connection is rejected immediately
// ─────────────────────────────────────────────
const authenticateSocket = (socket, next) => {
  try {
    // Token is sent from frontend during socket connection:
    // io({ auth: { token: accessToken } })
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication token missing"));
    }

    // Verify token using the same secret as HTTP middleware
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

    // Attach user info to socket so all event handlers can access it
    socket.userId = decoded.id;
    socket.userName = decoded.name;
    socket.userAvatar = decoded.avatar;

    next(); // allow the connection
  } catch (error) {
    next(new Error("Invalid or expired token"));
  }
};

// ─────────────────────────────────────────────
// INIT SOCKET — Main entry point
// Called once in server.js with the io instance
// Sets up auth middleware and all event listeners
// ─────────────────────────────────────────────
export const initSocket = (io) => {

  // Apply auth middleware to every incoming socket connection
  io.use(authenticateSocket);

  io.on("connection", (socket) => {
    console.log(`🔌 Socket connected: ${socket.id} | User: ${socket.userId}`);

    // ─────────────────────────────────────────────
    // EVENT: join-room
    // Fired when a user opens the editor for a room
    // Adds them to the Socket.io room (channel) so they
    // receive all real-time events for that room
    // ─────────────────────────────────────────────
    socket.on("join-room", async ({ roomId }) => {
      try {
        // Verify user is actually a member of this room in DB
        const room = await Room.findById(roomId);

        if (!room || !room.isActive) {
          socket.emit("error", { message: "Room not found" });
          return;
        }

        // Check if user is owner or participant
        const isOwner = room.owner.toString() === socket.userId;
        const isParticipant = room.participants.some(
          (p) => p.user.toString() === socket.userId
        );

        if (!isOwner && !isParticipant) {
          socket.emit("error", { message: "You are not a member of this room" });
          return;
        }

        // Leave any previous room the socket was in
        // A user should only be in one room at a time
        if (socket.currentRoom) {
          socket.leave(socket.currentRoom);
          handleLeaveRoom(io, socket);
        }

        // Join the Socket.io room (channel identified by roomId)
        socket.join(roomId);
        socket.currentRoom = roomId;

        // Get user's role in this room for frontend display
        const userRole = room.getParticipantRole(socket.userId);

        // Store user info in our connected users map
        connectedUsers.set(socket.id, {
          userId: socket.userId,
          name: socket.userName,
          avatar: socket.userAvatar,
          roomId,
          role: userRole,
        });

        // Send the current code state to the newly joined user
        // So their Monaco Editor is immediately in sync with everyone else
        const code = await Code.findOne({ room: roomId });
        socket.emit("code:init", {
          content: code?.content || "// Start coding here...",
          language: code?.language || "javascript",
          version: code?.version || 1,
        });

        // Tell everyone in the room (including new user) who is online
        const roomUsers = getRoomUsers(roomId);
        io.to(roomId).emit("room:users", roomUsers);

        // Announce to others that this user joined
        socket.to(roomId).emit("room:user-joined", {
          userId: socket.userId,
          name: socket.userName,
          avatar: socket.userAvatar,
          role: userRole,
        });

        console.log(`👥 User ${socket.userName} joined room ${roomId}`);
      } catch (error) {
        console.error("join-room error:", error);
        socket.emit("error", { message: "Failed to join room" });
      }
    });

    // ─────────────────────────────────────────────
    // EVENT: code:change
    // Fired on every keystroke in the Monaco Editor
    // Broadcasts the change to all OTHER users in the room
    // Does NOT save to DB — that happens on manual save via REST API
    // The delta approach (sending only changes) is more efficient than
    // sending the entire code content on every keystroke
    // ─────────────────────────────────────────────
    socket.on("code:change", ({ roomId, delta, content }) => {
      // socket.to() sends to everyone in the room EXCEPT the sender
      // This prevents the sender from receiving their own changes
      socket.to(roomId).emit("code:update", {
        delta,    // Monaco editor change delta (efficient patch)
        content,  // full content as fallback for new joiners
        sentBy: socket.userId,
      });
    });

    // ─────────────────────────────────────────────
    // EVENT: code:language-change
    // Fired when the owner/editor changes the programming language
    // All users' Monaco Editor syntax highlighting updates in real-time
    // ─────────────────────────────────────────────
    socket.on("code:language-change", async ({ roomId, language }) => {
      try {
        // Update language in DB so new joiners get the correct language
        await Code.findOneAndUpdate({ room: roomId }, { language });

        // Broadcast to everyone in the room including sender
        io.to(roomId).emit("code:language-updated", { language });
      } catch (error) {
        socket.emit("error", { message: "Failed to update language" });
      }
    });

    // ─────────────────────────────────────────────
    // EVENT: cursor:move
    // Fired when a user moves their cursor or selection in Monaco
    // Broadcasts cursor position to others so they can see
    // each other's cursors (like Google Docs / VS Code Live Share)
    // ─────────────────────────────────────────────
    socket.on("cursor:move", ({ roomId, cursor }) => {
      // cursor = { lineNumber, column, selection } from Monaco
      socket.to(roomId).emit("cursor:update", {
        userId: socket.userId,
        name: socket.userName,
        avatar: socket.userAvatar,
        cursor, // position data to render the remote cursor in Monaco
      });
    });

    // ─────────────────────────────────────────────
    // EVENT: chat:message
    // In-room text chat alongside the code editor
    // Messages are broadcast to all room members in real-time
    // Chat history is NOT persisted to DB (session-only)
    // ─────────────────────────────────────────────
    socket.on("chat:message", ({ roomId, message }) => {
      if (!message || message.trim() === "") return;

      // Broadcast to everyone in the room including the sender
      // so the sender also sees their own message in the chat
      io.to(roomId).emit("chat:new-message", {
        userId: socket.userId,
        name: socket.userName,
        avatar: socket.userAvatar,
        message: message.trim(),
        timestamp: new Date().toISOString(),
      });
    });

    // ─────────────────────────────────────────────
    // EVENT: webrtc:offer
    // Part of WebRTC signaling for peer-to-peer video/voice calls
    // Forwards the SDP offer from caller to the target peer
    // Socket.io acts as the signaling server — actual video goes peer-to-peer
    // ─────────────────────────────────────────────
    socket.on("webrtc:offer", ({ targetSocketId, offer }) => {
      // Send offer to specific target peer (not broadcast to whole room)
      io.to(targetSocketId).emit("webrtc:offer", {
        offer,
        fromSocketId: socket.id,
        fromUserId: socket.userId,
        fromName: socket.userName,
      });
    });

    // ─────────────────────────────────────────────
    // EVENT: webrtc:answer
    // Forwards the SDP answer from callee back to the caller
    // Completes the WebRTC handshake so video stream can start
    // ─────────────────────────────────────────────
    socket.on("webrtc:answer", ({ targetSocketId, answer }) => {
      io.to(targetSocketId).emit("webrtc:answer", {
        answer,
        fromSocketId: socket.id,
      });
    });

    // ─────────────────────────────────────────────
    // EVENT: webrtc:ice-candidate
    // ICE candidates are network path options for the WebRTC connection
    // Both peers exchange candidates until they find the best path
    // Socket.io relays them until the direct peer connection is established
    // ─────────────────────────────────────────────
    socket.on("webrtc:ice-candidate", ({ targetSocketId, candidate }) => {
      io.to(targetSocketId).emit("webrtc:ice-candidate", {
        candidate,
        fromSocketId: socket.id,
      });
    });

    // ─────────────────────────────────────────────
    // EVENT: webrtc:user-ready
    // Fired when a user enables their camera/mic and is ready for a call
    // Notifies others in the room so they can initiate a WebRTC offer
    // ─────────────────────────────────────────────
    socket.on("webrtc:user-ready", ({ roomId }) => {
      socket.to(roomId).emit("webrtc:user-ready", {
        socketId: socket.id,
        userId: socket.userId,
        name: socket.userName,
        avatar: socket.userAvatar,
      });
    });

    // ─────────────────────────────────────────────
    // EVENT: webrtc:leave-call
    // Fired when a user turns off their camera/mic or leaves the call
    // Others remove that user's video tile from the UI
    // ─────────────────────────────────────────────
    socket.on("webrtc:leave-call", ({ roomId }) => {
      socket.to(roomId).emit("webrtc:user-left-call", {
        socketId: socket.id,
        userId: socket.userId,
      });
    });

    // ─────────────────────────────────────────────
    // EVENT: leave-room
    // Fired when user manually navigates away from the room
    // Cleans up their presence and notifies others
    // ─────────────────────────────────────────────
    socket.on("leave-room", ({ roomId }) => {
      socket.leave(roomId);
      handleLeaveRoom(io, socket);
      console.log(`👋 User ${socket.userName} left room ${roomId}`);
    });

    // ─────────────────────────────────────────────
    // EVENT: disconnect
    // Fired automatically when socket connection drops
    // (browser closed, internet lost, page refresh etc.)
    // Same cleanup as leave-room but triggered by the browser/network
    // ─────────────────────────────────────────────
    socket.on("disconnect", () => {
      console.log(`❌ Socket disconnected: ${socket.id}`);
      handleLeaveRoom(io, socket);
    });
  });
};

// ─────────────────────────────────────────────
// HELPER — Handle user leaving a room
// Called on both manual leave-room and auto disconnect
// Removes user from connectedUsers map and notifies room
// ─────────────────────────────────────────────
const handleLeaveRoom = (io, socket) => {
  const user = connectedUsers.get(socket.id);

  if (!user) return; // user wasn't in a room, nothing to clean up

  const { roomId } = user;

  // Remove from our in-memory map
  connectedUsers.delete(socket.id);

  // Tell others in the room this user left
  socket.to(roomId).emit("room:user-left", {
    userId: socket.userId,
    name: socket.userName,
  });

  // Send updated online users list to remaining members
  const remainingUsers = getRoomUsers(roomId);
  io.to(roomId).emit("room:users", remainingUsers);
};

// ─────────────────────────────────────────────
// HELPER — Get all online users in a specific room
// Filters connectedUsers map by roomId
// Returns array of user objects for the frontend to display
// ─────────────────────────────────────────────
const getRoomUsers = (roomId) => {
  const users = [];

  // Iterate over all connected users and filter by room
  connectedUsers.forEach((user) => {
    if (user.roomId === roomId) {
      users.push({
        userId: user.userId,
        name: user.name,
        avatar: user.avatar,
        role: user.role,
      });
    }
  });

  return users;
};