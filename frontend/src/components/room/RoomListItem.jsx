import { useNavigate } from "react-router-dom";

// ─────────────────────────────────────────────
// ROOM LIST ITEM
// A single row in the dashboard's room list — not a "card" with padding and shadow
// Matches the dense, functional list style of real dev tools
// ─────────────────────────────────────────────
const RoomListItem = ({ room, currentUserId }) => {
  const navigate = useNavigate();

  const isOwner = room.owner._id === currentUserId;
  const participantCount = room.participants.length + 1; // +1 for owner

  return (
    <div
      onClick={() => navigate(`/room/${room._id}`)}
      className="flex items-center justify-between px-3 py-2.5 border-b border-border hover:bg-panel cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-sm text-text truncate">{room.name}</span>
        <span className="text-xs text-text-muted font-mono px-1.5 py-0.5 border border-border rounded">
          {room.language}
        </span>
        {room.isPrivate && (
          <span className="text-xs text-text-muted">Private</span>
        )}
      </div>

      <div className="flex items-center gap-4 shrink-0 text-xs text-text-muted">
        <span>{participantCount} {participantCount === 1 ? "member" : "members"}</span>
        {isOwner && <span>Owner</span>}
      </div>
    </div>
  );
};

export default RoomListItem;