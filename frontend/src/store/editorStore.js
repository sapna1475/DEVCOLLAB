import { create } from "zustand";

// ─────────────────────────────────────────────
// EDITOR STORE (Zustand)
// Holds the live code content, language, online users, and cursor positions
// Separate from roomStore because this data changes extremely frequently
// (every keystroke) and we don't want to re-render room-list components
// ─────────────────────────────────────────────
export const useEditorStore = create((set) => ({
  content: "",
  language: "javascript",
  onlineUsers: [],
  remoteCursors: {}, // { userId: { name, avatar, cursor } }
  lastSaved: null,
  isSaving: false,

  setContent: (content) => set({ content }),
  setLanguage: (language) => set({ language }),
  setOnlineUsers: (onlineUsers) => set({ onlineUsers }),

  // Merge a single remote cursor update without replacing the whole object
  updateRemoteCursor: (userId, cursorData) =>
    set((state) => ({
      remoteCursors: { ...state.remoteCursors, [userId]: cursorData },
    })),

  removeRemoteCursor: (userId) =>
    set((state) => {
      const updated = { ...state.remoteCursors };
      delete updated[userId];
      return { remoteCursors: updated };
    }),

  setLastSaved: (lastSaved) => set({ lastSaved }),
  setIsSaving: (isSaving) => set({ isSaving }),

  // Reset everything — called when leaving a room
  reset: () =>
    set({
      content: "",
      language: "javascript",
      onlineUsers: [],
      remoteCursors: {},
      lastSaved: null,
      isSaving: false,
    }),
}));