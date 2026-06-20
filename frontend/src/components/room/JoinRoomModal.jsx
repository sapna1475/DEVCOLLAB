import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../../api/axios";

// ─────────────────────────────────────────────
// JOIN ROOM MODAL
// User enters an invite code, gets navigated straight into the room on success
// ─────────────────────────────────────────────
const JoinRoomModal = ({ onClose }) => {
  const [inviteCode, setInviteCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const { data } = await api.post("/rooms/join", { inviteCode });
      navigate(`/room/${data.room._id}`);
      onClose();
    } catch (error) {
      const message = error.response?.data?.message || "Failed to join room";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-bg border border-border rounded w-full max-w-sm mx-4 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-sm font-semibold text-text mb-4">Join a room</h2>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-sm text-text-muted mb-1">Invite code</label>
            <input
              type="text"
              required
              autoFocus
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 text-sm bg-bg border border-border rounded text-text focus:border-accent outline-none font-mono"
              placeholder="e.g. K9XM2QPR"
              maxLength={8}
            />
          </div>

          <div className="flex gap-2 mt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 text-sm border border-border text-text px-3 py-2 rounded hover:bg-panel"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 text-sm bg-accent text-white px-3 py-2 rounded hover:opacity-90 disabled:opacity-50"
            >
              {isSubmitting ? "Joining..." : "Join"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default JoinRoomModal;