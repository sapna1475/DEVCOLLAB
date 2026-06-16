import mongoose from "mongoose";

// ─────────────────────────────────────────────
// SNAPSHOT SUB-SCHEMA
// A snapshot is a saved version of the code at a specific point in time
// Think of it like a manual "git commit" inside the editor
// Users can save snapshots and roll back to them later
// ─────────────────────────────────────────────
const snapshotSchema = new mongoose.Schema({
  content: {
    type: String,
    default: "",  // full code content at the time of snapshot
  },

  // Who triggered the save
  savedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },

  savedAt: {
    type: Date,
    default: Date.now,
  },

  // Version number at the time this snapshot was taken
  // Helps order snapshots and track history
  version: {
    type: Number,
  },
});

// ─────────────────────────────────────────────
// CODE SCHEMA
// One Code document per Room — stores the live code + full snapshot history
// The "content" field is the live editor state, synced via Socket.io
// "snapshots" is the manual save history
// ─────────────────────────────────────────────
const codeSchema = new mongoose.Schema(
  {
    // Each code document belongs to exactly one room
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      required: true,
      unique: true, // one code doc per room — enforced at DB level
    },

    // The actual live code content in the editor
    // Updated every time a user types (via socket) or manually saves (via API)
    content: {
      type: String,
      default: "// Start coding here...",
    },

    // Mirrors the room's language setting
    // Stored here too so we can query code without populating the room
    language: {
      type: String,
      default: "javascript",
    },

    // Tracks who last edited the code
    // Displayed in the UI as "Last edited by <name>"
    lastEditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    // Auto-incrementing version counter
    // Increments on every manual save (not on every keystroke)
    // Used to label snapshots and detect conflicts
    version: {
      type: Number,
      default: 1,
    },

    // Array of saved snapshots (manual saves by editors/owners)
    // Capped at 20 snapshots per room to avoid bloating the document
    snapshots: {
      type: [snapshotSchema],
      validate: {
        validator: function (arr) {
          return arr.length <= 20; // max 20 snapshots per room
        },
        message: "Cannot store more than 20 snapshots per room",
      },
    },
  },
  {
    timestamps: true, // createdAt = room creation, updatedAt = last code save
  }
);

// ─────────────────────────────────────────────
// INSTANCE METHOD — Add a snapshot
// Call this instead of pushing directly to ensure version is always set
// Usage: await code.addSnapshot(content, userId)
// Automatically removes oldest snapshot if limit is reached
// ─────────────────────────────────────────────
codeSchema.methods.addSnapshot = async function (content, userId) {
  // If already at 20 snapshots, remove the oldest one (index 0)
  if (this.snapshots.length >= 20) {
    this.snapshots.shift(); // removes first element (oldest)
  }

  // Push new snapshot with current version number
  this.snapshots.push({
    content,
    savedBy: userId,
    savedAt: new Date(),
    version: this.version,
  });

  // Increment the version counter for the next save
  this.version += 1;

  await this.save();
};

export default mongoose.model("Code", codeSchema);