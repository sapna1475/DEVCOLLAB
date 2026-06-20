import express from "express";
import {
  createOrder,
  verifyPayment,
  getPaymentHistory,
  getPremiumStatus,
} from "../controllers/payment.js";
import { protect } from "../middleware/auth.js";
import { paymentLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();

// ─────────────────────────────────────────────
// All payment routes require authentication
// Users must be logged in to create orders or check premium status
//
// Razorpay payment flow:
// 1. Frontend calls POST /create-order → gets razorpayOrderId
// 2. Frontend opens Razorpay checkout modal with the orderId
// 3. User completes payment on Razorpay
// 4. Razorpay returns paymentId + signature to frontend
// 5. Frontend calls POST /verify with those details
// 6. Backend verifies → activates premium on user account
// ─────────────────────────────────────────────

// POST /api/payment/create-order → Step 1: create Razorpay order
// paymentLimiter applied → max 20 payment attempts per IP per hour
// Prevents abuse of order creation endpoint
router.post("/create-order", protect, paymentLimiter, createOrder);

// POST /api/payment/verify → Step 2: verify payment signature + activate premium
// No rate limiter here — this should always go through after a real payment
router.post("/verify", protect, verifyPayment);

// GET /api/payment/history → get all past payments for logged-in user
// Shown in the billing/subscription settings page
router.get("/history", protect, getPaymentHistory);

// GET /api/payment/status → check if user's premium is currently active
// Frontend calls this to conditionally show/hide premium features
router.get("/status", protect, getPremiumStatus);

export default router;