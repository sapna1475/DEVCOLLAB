import { create } from "zustand";

// ─────────────────────────────────────────────
// AUTH STORE (Zustand)
// Holds the logged-in user's data and access token in memory
// Access token is NEVER persisted to localStorage — kept in memory only
// This is intentional: if an XSS attack reads localStorage, it can't steal the token
// Refresh token (httpOnly cookie) handles restoring sessions on page reload
// ─────────────────────────────────────────────
export const useAuthStore = create((set) => ({
  user: null,          // { _id, name, email, avatar, isPremium, ... }
  accessToken: null,   // short-lived JWT, kept in memory only
  isLoading: true,      // true while we check session on app load

  // Called after successful login/register
  setAuth: (user, accessToken) => set({ user, accessToken, isLoading: false }),

  // Called on logout or when refresh token is invalid/expired
  clearAuth: () => set({ user: null, accessToken: null, isLoading: false }),

  // Called once on app load after attempting silent refresh
  setLoading: (isLoading) => set({ isLoading }),
}));