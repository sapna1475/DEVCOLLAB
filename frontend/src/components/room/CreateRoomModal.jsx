import { useState } from "react";
import toast from "react-hot-toast";
import api from "../../api/axios";
import { useRoomStore } from "../../store/roomStore";

const LANGUAGES = [
  "javascript", "typescript", "python", "java",
  "cpp", "c", "go", "rust", "html", "css",
];

// ─────────────────────────────────────────────
// CREATE ROOM MODAL
// Plain centered panel — no backdrop blur, just a dimmed overlay
// Closes on backdrop click or Escape key
// ─────────────────────────────────────────────
const CreateRoomModal = ({ onClose }) => {
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const addRoom = useRoomStore((state) => state.addRoom);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const { data } = await api.post("/rooms", { name, language, isPrivate });
      addRoom(data.room);
      toast.success("Room created");
      onClose();
    } catch (error) {
      const message = error.response?.data?.message || "Failed to create room";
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
        onClick={(e) => e.stopPropagation()} // prevent backdrop click from closing when clicking inside
      >
        <h2 className="text-sm font-semibold text-text mb-4">New room</h2>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-sm text-text-muted mb-1">Room name</label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-bg border border-border rounded text-text focus:border-accent outline-none"
              placeholder="e.g. API refactor"
            />
          </div>

          <div>
            <label className="block text-sm text-text-muted mb-1">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-bg border border-border rounded text-text focus:border-accent outline-none"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-sm text-text-muted">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="accent-accent"
            />
            Private room — requires invite code to join
          </label>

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
              {isSubmitting ? "Creating..." : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateRoomModal;