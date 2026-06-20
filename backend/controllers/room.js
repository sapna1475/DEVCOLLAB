import Room from "../models/Room.js";
import Code from "../models/Code.js";
import User from "../models/User.js";

// ─────────────────────────────────────────────
// @route   POST /api/rooms
// @access  Private
// @desc    Create a new collaboration room
//          Also creates the associated Code document for the room
// ─────────────────────────────────────────────
export const createRoom = async (req, res) => {
  try {
    const { name, language, isPrivate, isPremiumRoom } = req.body;

    // Only premium users can create premium rooms
    if (isPremiumRoom && !req.user.isPremiumActive()) {
      return res.status(403).json({
        message: "Upgrade to premium to create premium rooms",
      });
    }

    // Create the room — owner is set to logged-in user
    const room = await Room.create({
      name,
      language: language || "javascript",
      isPrivate: isPrivate || false,
      isPremiumRoom: isPremiumRoom || false,
      owner: req.user._id,
      // Premium rooms allow up to 20 participants, free rooms allow 5
      maxParticipants: isPremiumRoom ? 20 : 5,
      participants: [], // owner is tracked separately via room.owner
    });

    // Create a Code document linked to this room
    // Every room gets exactly one Code document (one-to-one relationship)
    await Code.create({
      room: room._id,
      language: room.language,
      content: "// Start coding here...",
    });

    res.status(201).json({ success: true, room });
  } catch (error) {
    console.error("CREATE ROOM ERROR:", error);
    res.status(500).json({ message: "Server error creating room" });
  }
};

// ─────────────────────────────────────────────
// @route   POST /api/rooms/join
// @access  Private
// @desc    Join an existing room using an invite code
// ─────────────────────────────────────────────
export const joinRoom = async (req, res) => {
  try {
    const { inviteCode } = req.body;

    if (!inviteCode) {
      return res.status(400).json({ message: "Invite code is required" });
    }

    // Find room by invite code (case-insensitive)
    const room = await Room.findOne({
      inviteCode: inviteCode.toUpperCase(),
      isActive: true,
    });

    if (!room) {
      return res.status(404).json({ message: "Invalid invite code or room is closed" });
    }

    // Check if user is already in the room (or is the owner)
    const isOwner = room.owner.toString() === req.user._id.toString();
    const isParticipant = room.participants.some(
      (p) => p.user.toString() === req.user._id.toString()
    );

    if (isOwner || isParticipant) {
      // Already a member — just return the room so frontend can redirect
      return res.status(200).json({ success: true, room, alreadyMember: true });
    }

    // Use instance method from Room model to check participant limit
    if (room.isFull()) {
      return res.status(403).json({ message: "Room is full" });
    }

    // Add user as viewer by default — owner can promote them later
    room.participants.push({ user: req.user._id, role: "viewer" });
    await room.save();

    res.status(200).json({ success: true, room });
  } catch (error) {
    res.status(500).json({ message: "Server error joining room" });
  }
};

// ─────────────────────────────────────────────
// @route   GET /api/rooms
// @access  Private
// @desc    Get all rooms the logged-in user is part of (owns or is participant)
// ─────────────────────────────────────────────
export const getMyRooms = async (req, res) => {
  try {
    // Find rooms where user is either the owner OR a participant
    const rooms = await Room.find({
      $or: [
        { owner: req.user._id },
        { "participants.user": req.user._id },
      ],
      isActive: true,
    })
      .populate("owner", "name avatar email") // replace owner ID with user data
      .sort({ updatedAt: -1 }); // most recently active first

    res.status(200).json({ success: true, rooms });
  } catch (error) {
    res.status(500).json({ message: "Server error fetching rooms" });
  }
};

// ─────────────────────────────────────────────
// @route   GET /api/rooms/:roomId
// @access  Private (any room member)
// @desc    Get a single room's details including all participants
// ─────────────────────────────────────────────
export const getRoomById = async (req, res) => {
  try {
    const room = await Room.findById(req.params.roomId)
      .populate("owner", "name avatar email")
      .populate("participants.user", "name avatar email"); // populate nested user refs

    if (!room || !room.isActive) {
      return res.status(404).json({ message: "Room not found" });
    }

    res.status(200).json({ success: true, room });
  } catch (error) {
    res.status(500).json({ message: "Server error fetching room" });
  }
};

// ─────────────────────────────────────────────
// @route   PATCH /api/rooms/:roomId/participant-role
// @access  Private (owner only)
// @desc    Change a participant's role (promote viewer to editor, etc.)
// ─────────────────────────────────────────────
export const updateParticipantRole = async (req, res) => {
  try {
    const { userId, role } = req.body;

    if (!["editor", "viewer"].includes(role)) {
      return res.status(400).json({ message: "Role must be editor or viewer" });
    }

    // req.room is attached by requireRoomRole middleware
    const room = req.room;

    // Find the participant in the array and update their role
    const participant = room.participants.find(
      (p) => p.user.toString() === userId
    );

    if (!participant) {
      return res.status(404).json({ message: "Participant not found in room" });
    }

    participant.role = role;
    await room.save();

    res.status(200).json({ success: true, message: `Role updated to ${role}`, room });
  } catch (error) {
    res.status(500).json({ message: "Server error updating role" });
  }
};

// ─────────────────────────────────────────────
// @route   DELETE /api/rooms/:roomId/leave
// @access  Private (any participant)
// @desc    Leave a room — owner cannot leave (must delete instead)
// ─────────────────────────────────────────────
export const leaveRoom = async (req, res) => {
  try {
    const room = await Room.findById(req.params.roomId);

    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }

    // Owner cannot leave — they must delete the room
    if (room.owner.toString() === req.user._id.toString()) {
      return res.status(400).json({
        message: "Owner cannot leave. Delete the room instead.",
      });
    }

    // Remove user from participants array
    room.participants = room.participants.filter(
      (p) => p.user.toString() !== req.user._id.toString()
    );

    await room.save();

    res.status(200).json({ success: true, message: "Left the room successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error leaving room" });
  }
};

// ─────────────────────────────────────────────
// @route   DELETE /api/rooms/:roomId
// @access  Private (owner only)
// @desc    Soft delete a room — marks isActive: false instead of removing from DB
//          Preserves code history and payment records linked to the room
// ─────────────────────────────────────────────
export const deleteRoom = async (req, res) => {
  try {
    const room = await Room.findById(req.params.roomId);

    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }

    // Only the owner can delete the room
    if (room.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the owner can delete this room" });
    }

    // Soft delete — we keep the document but mark it inactive
    room.isActive = false;
    await room.save();

    res.status(200).json({ success: true, message: "Room deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error deleting room" });
  }
};