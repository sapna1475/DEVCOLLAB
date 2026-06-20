import { useEffect, useState } from "react";
import { Plus, LogIn } from "lucide-react";
import api from "../api/axios";
import { useRoomStore } from "../store/roomStore";
import { useAuthStore } from "../store/authStore";
import RoomListItem from "../components/room/RoomListItem";
import CreateRoomModal from "../components/room/CreateRoomModal";
import JoinRoomModal from "../components/room/JoinRoomModal";

// ─────────────────────────────────────────────
// DASHBOARD
// Lists all rooms the user is part of — dense list, not a card grid
// Two actions: create a room, join one via invite code
// ─────────────────────────────────────────────
const Dashboard = () => {
  const { rooms, setRooms, isLoadingRooms, setLoadingRooms } = useRoomStore();
  const { user } = useAuthStore();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);

  useEffect(() => {
    const fetchRooms = async () => {
      setLoadingRooms(true);
      try {
        const { data } = await api.get("/rooms");
        setRooms(data.rooms);
      } catch (error) {
        console.error("Failed to fetch rooms:", error);
      } finally {
        setLoadingRooms(false);
      }
    };

    fetchRooms();
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-base font-semibold text-text">Your rooms</h1>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowJoinModal(true)}
            className="flex items-center gap-1.5 text-sm border border-border text-text px-3 py-1.5 rounded hover:bg-panel"
          >
            <LogIn size={14} />
            Join
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 text-sm bg-accent text-white px-3 py-1.5 rounded hover:opacity-90"
          >
            <Plus size={14} />
            New room
          </button>
        </div>
      </div>

      <div className="border border-border rounded">
        {isLoadingRooms ? (
          <div className="px-3 py-8 text-center text-sm text-text-muted">
            Loading rooms...
          </div>
        ) : rooms.length === 0 ? (
          <div className="px-3 py-8 text-center text-sm text-text-muted">
            No rooms yet. Create one to get started.
          </div>
        ) : (
          rooms.map((room) => (
            <RoomListItem key={room._id} room={room} currentUserId={user._id} />
          ))
        )}
      </div>

      {showCreateModal && (
        <CreateRoomModal onClose={() => setShowCreateModal(false)} />
      )}
      {showJoinModal && (
        <JoinRoomModal onClose={() => setShowJoinModal(false)} />
      )}
    </div>
  );
};

export default Dashboard;