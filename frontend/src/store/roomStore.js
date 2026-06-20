import { create } from "zustand";

// ─────────────────────────────────────────────
// ROOM STORE (Zustand)
// Holds the list of rooms the user owns or is a participant in
// Also holds the currently active room (used inside the Editor page)
// ─────────────────────────────────────────────
export const useRoomStore = create((set) => ({
  rooms: [],
  activeRoom: null,
  isLoadingRooms: false,

  setRooms: (rooms) => set({ rooms }),

  addRoom: (room) => set((state) => ({ rooms: [room, ...state.rooms] })),

  setActiveRoom: (room) => set({ activeRoom: room }),

  setLoadingRooms: (isLoadingRooms) => set({ isLoadingRooms }),

  // Remove a room from the list after deletion or leaving
  removeRoom: (roomId) =>
    set((state) => ({
      rooms: state.rooms.filter((r) => r._id !== roomId),
    })),
}));