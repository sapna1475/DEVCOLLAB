import express from "express";
import {
  register,
  login,
  logout,
  refreshAccessToken,
  getMe,
  updateProfile,
  changePassword,
} from "../controllers/auth.js";
import { protect } from "../middleware/auth.js";
import { authLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();

// ─────────────────────────────────────────────
// PUBLIC ROUTES
// No token required — these are called before the user is logged in
// authLimiter applied to login + register to prevent brute force attacks
// (max 10 attempts per IP per 15 minutes — defined in rateLimiter.js)
// ─────────────────────────────────────────────

// POST /api/auth/register → create new account
router.post("/register", authLimiter, register);

// POST /api/auth/login → login, returns access token + sets refresh cookie
router.post("/login", authLimiter, login);

// POST /api/auth/refresh → use httpOnly refresh cookie to get new access token
// Called automatically by frontend when access token expires (every 15 minutes)
router.post("/refresh", refreshAccessToken);

// ─────────────────────────────────────────────
// PRIVATE ROUTES
// protect middleware runs first — verifies JWT and attaches req.user
// If token is missing/invalid, protect returns 401 before controller runs
// ─────────────────────────────────────────────

// POST /api/auth/logout → clears refresh cookie + invalidates token in DB
router.post("/logout", protect, logout);

// GET /api/auth/me → returns logged-in user's profile
// Frontend calls this on app load to restore session state
router.get("/me", protect, getMe);

// PATCH /api/auth/update-profile → update name or avatar
router.patch("/update-profile", protect, updateProfile);

// PATCH /api/auth/change-password → verify old password then set new one
router.patch("/change-password", protect, changePassword);

export default router;