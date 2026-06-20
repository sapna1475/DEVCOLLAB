import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../api/axios";
import { useSocket } from "../hooks/useSocket";
import { useEditorStore } from "../store/editorStore";
import { useAuthStore } from "../store/authStore";
import CodeEditor from "../components/editor/CodeEditor";
import EditorToolbar from "../components/editor/EditorToolbar";
import ParticipantList from "../components/room/ParticipantList";

// ─────────────────────────────────────────────
// EDITOR PAGE
// Main collaboration screen — toolbar, code editor, participant sidebar
// Owns the socket connection and joins the room on mount
// ─────────────────────────────────────────────
const Editor = () => {
  const { roomId } = useParams();
  const socketRef = useSocket();
  const { user } = useAuthStore();

  const {
    setContent,
    setLanguage,
    setOnlineUsers,
    reset,
  } = useEditorStore();

  const [room, setRoom] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch room details once on mount (owner, participants, language)
  useEffect(() => {
    const fetchRoom = async () => {
      try {
        const { data } = await api.get(`/rooms/${roomId}`);
        setRoom(data.room);

        // Determine current user's role to control editor permissions
        const isOwner = data.room.owner._id === user._id;
        if (isOwner) {
          setUserRole("owner");
        } else {
          const participant = data.room.participants.find(
            (p) => p.user._id === user._id
          );
          setUserRole(participant?.role || "viewer");
        }
      } catch (error) {
        toast.error("Failed to load room");
      } finally {
        setIsLoading(false);
      }
    };

    fetchRoom();

    // Reset editor state when leaving this page (e.g. going back to dashboard)
    return () => reset();
  }, [roomId]);

  // Join the socket room once the socket connection is ready
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    socket.emit("join-room", { roomId });

    // Receive initial code state when joining
    socket.on("code:init", ({ content, language }) => {
      setContent(content);
      setLanguage(language);
    });

    // Receive list of currently online users in this room
    socket.on("room:users", (users) => {
      setOnlineUsers(users);
    });

    // Toast when someone joins/leaves — small, non-intrusive feedback
    socket.on("room:user-joined", (user) => {
      toast(`${user.name} joined`, { icon: null });
    });

    socket.on("room:user-left", (user) => {
      toast(`${user.name} left`, { icon: null });
    });

    socket.on("code:language-updated", ({ language }) => {
      setLanguage(language);
    });

    socket.on("error", ({ message }) => {
      toast.error(message);
    });

    return () => {
      socket.emit("leave-room", { roomId });
      socket.off("code:init");
      socket.off("room:users");
      socket.off("room:user-joined");
      socket.off("room:user-left");
      socket.off("code:language-updated");
      socket.off("error");
    };
  }, [socketRef.current, roomId]);

  if (isLoading) {
    return (
      <div className="h-[calc(100vh-48px)] flex items-center justify-center">
        <span className="text-sm text-text-muted">Loading room...</span>
      </div>
    );
  }

  const canEdit = userRole === "owner" || userRole === "editor";

  return (
    <div className="h-[calc(100vh-48px)] flex flex-col">
      <EditorToolbar
        room={room}
        roomId={roomId}
        canEdit={canEdit}
        socketRef={socketRef}
      />

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1">
          <CodeEditor socketRef={socketRef} roomId={roomId} canEdit={canEdit} />
        </div>
        <ParticipantList />
      </div>
    </div>
  );
};

export default Editor;