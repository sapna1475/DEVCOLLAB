import { useState } from "react";
import { Save, Camera, Users } from "lucide-react";
import api from "../../api/axios";
import toast from "react-hot-toast";
import { useEditorStore } from "../../store/editorStore";

const LANGUAGES = [
  "javascript", "typescript", "python", "java",
  "cpp", "c", "go", "rust", "html", "css",
];

// ─────────────────────────────────────────────
// EDITOR TOOLBAR
// Sits above the editor — room name, language selector, save button,
// online user count. Plain, dense, no icons-as-decoration.
// ─────────────────────────────────────────────
const EditorToolbar = ({ room, roomId, canEdit, socketRef, onToggleSnapshots }) => {
  const { content, language, setLanguage, onlineUsers, lastSaved, isSaving, setIsSaving, setLastSaved } = useEditorStore();
  const [isSavingSnapshot, setIsSavingSnapshot] = useState(false);

  // Manual save — persists current content to DB via REST API
  const handleSave = async () => {
    setIsSaving(true);
    try {
      await api.patch(`/code/${roomId}`, { content, language });
      setLastSaved(new Date());
    } catch (error) {
      toast.error("Failed to save");
    } finally {
      setIsSaving(false);
    }
  };

  // Change language — updates DB and broadcasts to all users via socket
  const handleLanguageChange = (e) => {
    const newLanguage = e.target.value;
    setLanguage(newLanguage);
    socketRef.current?.emit("code:language-change", { roomId, language: newLanguage });
  };

  // Create a named snapshot of the current code state
  const handleSnapshot = async () => {
    setIsSavingSnapshot(true);
    try {
      await api.post(`/code/${roomId}/snapshot`, { content });
      toast.success("Snapshot saved");
    } catch (error) {
      const message = error.response?.data?.message || "Failed to save snapshot";
      toast.error(message);
    } finally {
      setIsSavingSnapshot(false);
    }
  };

  return (
    <div className="h-10 border-b border-border flex items-center justify-between px-3 bg-bg">
      <div className="flex items-center gap-3">
        <span className="text-sm text-text truncate max-w-[200px]">{room?.name}</span>

        <select
          value={language}
          onChange={handleLanguageChange}
          disabled={!canEdit}
          className="text-xs bg-bg border border-border rounded px-1.5 py-1 text-text-muted disabled:opacity-60"
        >
          {LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>{lang}</option>
          ))}
        </select>

        {lastSaved && (
          <span className="text-xs text-text-muted">
            Saved {lastSaved.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onToggleSnapshots}
          className="flex items-center gap-1 text-xs text-text-muted hover:text-text px-2 py-1 rounded hover:bg-panel"
        >
          <Users size={13} />
          {onlineUsers.length} online
        </button>

        {canEdit && (
          <>
            <button
              onClick={handleSnapshot}
              disabled={isSavingSnapshot}
              className="flex items-center gap-1 text-xs text-text-muted hover:text-text px-2 py-1 rounded hover:bg-panel disabled:opacity-50"
            >
              <Camera size={13} />
              Snapshot
            </button>

            <button
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-1 text-xs bg-accent text-white px-2.5 py-1 rounded hover:opacity-90 disabled:opacity-50"
            >
              <Save size={13} />
              {isSaving ? "Saving..." : "Save"}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default EditorToolbar;