import Room from "../models/Room.js";

// RBAC = Role Based Access Control
// This middleware checks what role a user has inside a specific room
// Roles in order of power: owner > editor > viewer

// allowedRoles is an array e.g. ["owner", "editor"]
export const requireRoomRole = (allowedRoles) => {
  return async (req, res, next) => {
    try {
      // Room ID comes from the URL params e.g. /api/rooms/:roomId/code
      const roomId = req.params.roomId;
      const userId = req.user._id; // set by protect middleware

      // Fetch the room from DB
      const room = await Room.findById(roomId);

      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Check if user is the room owner (owners always have full access)
      const isOwner = room.owner.toString() === userId.toString();

      if (isOwner) {
        req.room = room; // attach room to request for use in controllers
        req.userRole = "owner";
        return next();
      }

      // Check if user is a participant and what their role is
      const participant = room.participants.find(
        (p) => p.user.toString() === userId.toString()
      );

      if (!participant) {
        return res.status(403).json({ message: "You are not a member of this room" });
      }

      // Check if participant's role is in the list of allowed roles
      if (!allowedRoles.includes(participant.role)) {
        return res.status(403).json({
          message: `Access denied. Required role: ${allowedRoles.join(" or ")}`,
        });
      }

      // Attach room and user's role to request for use downstream
      req.room = room;
      req.userRole = participant.role;

      next();
    } catch (error) {
      res.status(500).json({ message: "Server error in RBAC middleware" });
    }
  };
};

// Convenience middleware for common role checks
// Use these directly in routes instead of calling requireRoomRole every time

// Only owner can do this (e.g. delete room, change settings)
export const ownerOnly = requireRoomRole(["owner"]);

// Owner or editor can do this (e.g. edit code, save snapshots)
export const canEdit = requireRoomRole(["owner", "editor"]);

// Any room member can do this (e.g. view code, join video)
export const canView = requireRoomRole(["owner", "editor", "viewer"]);