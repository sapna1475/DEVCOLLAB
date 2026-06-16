import Code from "../models/Code.js";
import { io } from "../server.js";

// ─────────────────────────────────────────────
// @route   GET /api/code/:roomId
// @access  Private (any room member)
// @desc    Fetch the current code for a room
//          Called when a user first joins a room to load the editor state
// ─────────────────────────────────────────────
export const getCode = async (req, res) => {
  try {
    // Find code document linked to this room
    const code = await Code.findOne({ room: req.params.roomId })
      .populate("lastEditedBy", "name avatar"); // show who last edited

    if (!code) {
      return res.status(404).json({ message: "Code not found for this room" });
    }

    res.status(200).json({ success: true, code });
  } catch (error) {
    res.status(500).json({ message: "Server error fetching code" });
  }
};

// ─────────────────────────────────────────────
// @route   PATCH /api/code/:roomId
// @access  Private (owner or editor only — enforced by canEdit middleware)
// @desc    Manually save the current code content to DB
//          Note: Real-time sync happens via Socket.io, not this endpoint
//          This is for persistent saves (like Ctrl+S in VS Code)
// ─────────────────────────────────────────────
export const saveCode = async (req, res) => {
  try {
    const { content, language } = req.body;

    const code = await Code.findOne({ room: req.params.roomId });

    if (!code) {
      return res.status(404).json({ message: "Code document not found" });
    }

    // Update content and track who saved it
    code.content = content;
    code.language = language || code.language;
    code.lastEditedBy = req.user._id;

    await code.save();

    // Notify all users in the room via Socket.io that code was saved
    // This updates the "last saved" indicator in the editor UI
    io.to(req.params.roomId).emit("code:saved", {
      savedBy: req.user.name,
      savedAt: new Date(),
      version: code.version,
    });

    res.status(200).json({ success: true, code });
  } catch (error) {
    res.status(500).json({ message: "Server error saving code" });
  }
};

// ─────────────────────────────────────────────
// @route   POST /api/code/:roomId/snapshot
// @access  Private (owner or editor only)
// @desc    Save a named snapshot of the current code
//          Like a manual "commit" — users can roll back to any snapshot
// ─────────────────────────────────────────────
export const saveSnapshot = async (req, res) => {
  try {
    const { content } = req.body;

    const code = await Code.findOne({ room: req.params.roomId });

    if (!code) {
      return res.status(404).json({ message: "Code document not found" });
    }

    // addSnapshot() is defined in Code model — handles version increment + 20-cap
    await code.addSnapshot(content, req.user._id);

    res.status(201).json({
      success: true,
      message: `Snapshot v${code.version - 1} saved`,
      snapshots: code.snapshots,
    });
  } catch (error) {
    // Catch the custom validation error from the 20-snapshot limit
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: "Server error saving snapshot" });
  }
};

// ─────────────────────────────────────────────
// @route   GET /api/code/:roomId/snapshots
// @access  Private (any room member)
// @desc    Get all saved snapshots for a room
//          Displayed in the "History" panel in the editor
// ─────────────────────────────────────────────
export const getSnapshots = async (req, res) => {
  try {
    const code = await Code.findOne({ room: req.params.roomId })
      .populate("snapshots.savedBy", "name avatar"); // show who saved each snapshot

    if (!code) {
      return res.status(404).json({ message: "Code document not found" });
    }

    res.status(200).json({ success: true, snapshots: code.snapshots });
  } catch (error) {
    res.status(500).json({ message: "Server error fetching snapshots" });
  }
};

// ─────────────────────────────────────────────
// @route   POST /api/code/:roomId/restore/:version
// @access  Private (owner only)
// @desc    Restore code to a specific snapshot version
//          Overwrites current code content with snapshot content
// ─────────────────────────────────────────────
export const restoreSnapshot = async (req, res) => {
  try {
    const { version } = req.params;

    const code = await Code.findOne({ room: req.params.roomId });

    if (!code) {
      return res.status(404).json({ message: "Code document not found" });
    }

    // Find the snapshot matching the requested version number
    const snapshot = code.snapshots.find((s) => s.version === parseInt(version));

    if (!snapshot) {
      return res.status(404).json({ message: `Snapshot version ${version} not found` });
    }

    // Restore the code content from the snapshot
    code.content = snapshot.content;
    code.lastEditedBy = req.user._id;
    await code.save();

    // Push the restored code to all connected users in the room via socket
    // This updates everyone's Monaco Editor in real-time
    io.to(req.params.roomId).emit("code:restored", {
      content: snapshot.content,
      restoredBy: req.user.name,
      version: snapshot.version,
    });

    res.status(200).json({
      success: true,
      message: `Code restored to version ${version}`,
      code,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error restoring snapshot" });
  }
};