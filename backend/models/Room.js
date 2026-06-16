import mongoose from "mongoose";

// ─────────────────────────────────────────────
// PARTICIPANT SUB-SCHEMA
// Embedded inside Room — each entry is a user + their role in that room
// This is the core of our RBAC system at the room level
// owner  → full control (delete room, manage members, edit code)
// editor → can write and edit code
// viewer → read-only access
// ─────────────────────────────────────────────
const participantSchema = new mongoose.Schema({
  // Reference to the User document
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User", // enables .populate("participants.user") to get full user data
    required: true,
  },

  role: {
    type: String,
    enum: ["owner", "editor", "viewer"],
    default: "viewer", // new joiners get the least privilege by default
  },

  joinedAt: {
    type: Date,
    default: Date.now,
  },
});

// ─────────────────────────────────────────────
// ROOM SCHEMA
// A room is a collaborative coding session
// Each room has one owner, multiple participants, and one active code document
// ─────────────────────────────────────────────
const roomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Room name is required"],
      trim: true,
      maxlength: [100, "Room name cannot exceed 100 characters"],
    },

    // The user who created the room — always has full control
    // Stored separately from participants for quick owner checks
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Array of all users in the room with their roles
    // Owner is NOT duplicated here — owner check is done separately in RBAC
    participants: [participantSchema],

    // Programming language currently selected in the Monaco Editor
    // Frontend uses this to set syntax highlighting on load
    language: {
      type: String,
      default: "javascript",
      enum: [
        "javascript",
        "typescript",
        "python",
        "java",
        "cpp",
        "c",
        "go",
        "rust",
        "html",
        "css",
      ],
    },

    // Private rooms require an invite code to join
    // Public rooms are discoverable and open
    isPrivate: {
      type: Boolean,
      default: false,
    },

    // Auto-generated short code for sharing room invites
    // e.g. "A3BX92KP" — users enter this to join a private room
    inviteCode: {
      type: String,
      unique: true,
    },

    // Premium rooms allow more participants and advanced features
    // Only premium users can create premium rooms
    isPremiumRoom: {
      type: Boolean,
      default: false,
    },

    // Free rooms: max 5 participants
    // Premium rooms: max 20 participants (enforced in room controller)
    maxParticipants: {
      type: Number,
      default: 5,
    },

    // Soft delete flag — we don't actually delete rooms from DB
    // Instead we mark them inactive so history is preserved
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true, // createdAt = when room was created, updatedAt = last activity
  }
);

// ─────────────────────────────────────────────
// PRE-SAVE HOOK — Auto-generate invite code
// Runs before every .save() — only generates if inviteCode doesn't exist yet
// Produces an 8-character uppercase alphanumeric code e.g. "K9XM2QPR"
// ─────────────────────────────────────────────
roomSchema.pre("save", function (next) {
  if (!this.inviteCode) {
    // Math.random().toString(36) gives "0.4fzyo82mvyr"
    // .substring(2, 10) cuts it to "4fzyo82m"
    // .toUpperCase() makes it "4FZYO82M"
    this.inviteCode = Math.random().toString(36).substring(2, 10).toUpperCase();
  }
  next();
});

// ─────────────────────────────────────────────
// INSTANCE METHOD — Check if room is full
// Called before adding a new participant in room controller
// Usage: if (room.isFull()) return res.status(400).json(...)
// ─────────────────────────────────────────────
roomSchema.methods.isFull = function () {
  // +1 to account for the owner who isn't in participants array
  return this.participants.length + 1 >= this.maxParticipants;
};

// ─────────────────────────────────────────────
// INSTANCE METHOD — Get a participant's role
// Usage: const role = room.getParticipantRole(userId)
// Returns null if user is not in the room
// ─────────────────────────────────────────────
roomSchema.methods.getParticipantRole = function (userId) {
  // Check if user is the owner first
  if (this.owner.toString() === userId.toString()) return "owner";

  // Find user in participants array
  const participant = this.participants.find(
    (p) => p.user.toString() === userId.toString()
  );

  return participant ? participant.role : null;
};

export default mongoose.model("Room", roomSchema);