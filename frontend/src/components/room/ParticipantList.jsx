import { useEditorStore } from "../../store/editorStore";

// ─────────────────────────────────────────────
// PARTICIPANT LIST
// Sidebar showing who's currently online in the room
// Colored dot = online presence indicator — the one "signature" UI touch
// ─────────────────────────────────────────────
const ROLE_COLORS = {
  owner: "text-text",
  editor: "text-text",
  viewer: "text-text-muted",
};

const ParticipantList = () => {
  const onlineUsers = useEditorStore((state) => state.onlineUsers);

  return (
    <div className="w-48 border-l border-border bg-bg flex flex-col">
      <div className="px-3 py-2.5 border-b border-border">
        <span className="text-xs font-medium text-text-muted">
          Online ({onlineUsers.length})
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {onlineUsers.map((user) => (
          <div key={user.userId} className="flex items-center gap-2 px-3 py-2">
            {/* Presence dot — green means actively connected */}
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
            <span className={`text-sm truncate ${ROLE_COLORS[user.role] || "text-text"}`}>
              {user.name}
            </span>
            <span className="text-xs text-text-muted ml-auto">{user.role}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ParticipantList;