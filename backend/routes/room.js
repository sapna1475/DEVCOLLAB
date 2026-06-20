import express from "express";
import {
  createRoom,
  joinRoom,
  getMyRooms,
  getRoomById,
  updateParticipantRole,
  leaveRoom,
  deleteRoom,
} from "../controllers/room.js";
import { protect } from "../middleware/auth.js";
import { ownerOnly, canView } from "../middleware/rbac.js";

const router = express.Router();

// ─────────────────────────────────────────────
// All room routes require authentication
// protect runs on every route in this file
// ─────────────────────────────────────────────

// POST /api/rooms → create a new room
// Any logged-in user can create a room (premium check happens inside controller)
router.post("/", protect, createRoom);

// POST /api/rooms/join → join a room using invite code
// Any logged-in user can attempt to join with a valid invite code
router.post("/join", protect, joinRoom);

// GET /api/rooms → get all rooms the user owns or is a participant in
router.get("/", protect, getMyRooms);

// GET /api/rooms/:roomId → get a single room's full details + participants
// canView = owner, editor, or viewer (any room member can view room details)
router.get("/:roomId", protect, canView, getRoomById);

// PATCH /api/rooms/:roomId/participant-role → promote/demote a participant
// ownerOnly = only the room owner can change someone else's role
router.patch("/:roomId/participant-role", protect, ownerOnly, updateParticipantRole);

// DELETE /api/rooms/:roomId/leave → leave a room (participants only, not owner)
router.delete("/:roomId/leave", protect, leaveRoom);

// DELETE /api/rooms/:roomId → soft delete the room (owner only)
router.delete("/:roomId", protect, ownerOnly, deleteRoom);

export default router;