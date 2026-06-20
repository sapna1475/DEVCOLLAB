import express from "express";
import {
  getCode,
  saveCode,
  saveSnapshot,
  getSnapshots,
  restoreSnapshot,
} from "../controllers/code.js";
import { protect } from "../middleware/auth.js";
import { canView, canEdit, ownerOnly } from "../middleware/rbac.js";

const router = express.Router();

// ─────────────────────────────────────────────
// All code routes require authentication
// RBAC middleware (canView / canEdit / ownerOnly) runs after protect
// RBAC checks the user's role inside the specific room
//
// Role hierarchy reminder:
// canView  → owner + editor + viewer
// canEdit  → owner + editor
// ownerOnly→ owner only
// ─────────────────────────────────────────────

// GET /api/code/:roomId → fetch current code for a room
// Called when user first opens the editor — loads existing code into Monaco
// Any room member can view the code
router.get("/:roomId", protect, canView, getCode);

// PATCH /api/code/:roomId → manually save code content to DB
// Only editors and owners can save (viewers are read-only)
// Note: real-time sync is handled by Socket.io, this is for persistent saves
router.patch("/:roomId", protect, canEdit, saveCode);

// POST /api/code/:roomId/snapshot → create a named snapshot of current code
// Think of it like a manual git commit inside the editor
// Only editors and owners can create snapshots
router.post("/:roomId/snapshot", protect, canEdit, saveSnapshot);

// GET /api/code/:roomId/snapshots → get all saved snapshots for a room
// Displayed in the "History" panel — any member can browse history
router.get("/:roomId/snapshots", protect, canView, getSnapshots);

// POST /api/code/:roomId/restore/:version → restore code to a snapshot version
// Overwrites current code with the snapshot content for all users (via socket)
// Only owner can restore — too destructive for editors
router.post("/:roomId/restore/:version", protect, ownerOnly, restoreSnapshot);

export default router;