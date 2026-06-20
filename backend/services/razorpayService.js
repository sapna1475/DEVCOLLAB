import Razorpay from "razorpay";
import crypto from "crypto";

// ─────────────────────────────────────────────
// RAZORPAY CLIENT INSTANCE
// Initialized once and reused across all service functions
// Keeps credentials in one place — never hardcode keys anywhere else
// ─────────────────────────────────────────────
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// ─────────────────────────────────────────────
// PLAN CONFIG
// Single source of truth for all pricing
// All amounts in PAISE (₹1 = 100 paise)
// Update prices here only — controllers read from this object
// ─────────────────────────────────────────────
export const PLANS = {
  monthly: {
    amount: 49900,      // ₹499
    duration: 30,       // 30 days of premium
    label: "Monthly Plan",
    description: "DevCollab Premium - 1 Month",
  },
  yearly: {
    amount: 99900,      // ₹999
    duration: 365,      // 365 days of premium
    label: "Yearly Plan",
    description: "DevCollab Premium - 1 Year",
  },
};

// ─────────────────────────────────────────────
// SERVICE: createRazorpayOrder
// Creates a payment order on Razorpay's servers
// Returns the order object which contains the order_id
// Frontend uses this order_id to open the Razorpay checkout modal
//
// @param {string} plan      - "monthly" or "yearly"
// @param {string} userId    - MongoDB user ID (stored in order notes)
// @returns {object}         - Razorpay order object
// ─────────────────────────────────────────────
export const createRazorpayOrder = async (plan, userId) => {
  // Validate plan exists in our config
  if (!PLANS[plan]) {
    throw new Error(`Invalid plan: ${plan}. Must be monthly or yearly`);
  }

  const { amount, description } = PLANS[plan];

  // receipt is a unique identifier for this order on our end
  // Razorpay stores it so we can match it in their dashboard
  const receipt = `rcpt_${userId}_${Date.now()}`;

  const order = await razorpay.orders.create({
    amount,          // in paise
    currency: "INR",
    receipt,
    notes: {
      // notes are visible in Razorpay dashboard — useful for support/debugging
      userId: userId.toString(),
      plan,
      description,
    },
  });

  return order;
};

// ─────────────────────────────────────────────
// SERVICE: verifyRazorpaySignature
// Verifies that a payment is genuine using HMAC-SHA256
//
// How it works:
// 1. Razorpay signs the payment using our key_secret
// 2. They send the signature to the frontend after payment
// 3. Frontend forwards it to our backend
// 4. We recreate the signature using the same formula
// 5. If our signature matches theirs → payment is real
//    If not → someone tampered with the payment data
//
// @param {string} orderId    - Razorpay order ID
// @param {string} paymentId  - Razorpay payment ID (after user pays)
// @param {string} signature  - HMAC signature from Razorpay
// @returns {boolean}         - true if genuine, false if tampered
// ─────────────────────────────────────────────
export const verifyRazorpaySignature = (orderId, paymentId, signature) => {
  // Razorpay's signature formula:
  // HMAC_SHA256(orderId + "|" + paymentId, key_secret)
  const body = `${orderId}|${paymentId}`;

  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(body)
    .digest("hex"); // convert to hex string for comparison

  // Use timingSafeEqual to prevent timing attacks
  // Regular string comparison (===) is vulnerable to timing attacks
  // timingSafeEqual always takes the same time regardless of where strings differ
  const expectedBuffer = Buffer.from(expectedSignature, "utf-8");
  const receivedBuffer = Buffer.from(signature, "utf-8");

  // Buffers must be same length for timingSafeEqual
  if (expectedBuffer.length !== receivedBuffer.length) return false;

  return crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
};

// ─────────────────────────────────────────────
// SERVICE: fetchRazorpayPayment
// Fetches full payment details directly from Razorpay API
// Useful for double-checking payment status in case of disputes
// Also used for admin verification of specific payments
//
// @param {string} paymentId  - Razorpay payment ID (rzp_pay_xxx)
// @returns {object}          - Full Razorpay payment object
// ─────────────────────────────────────────────
export const fetchRazorpayPayment = async (paymentId) => {
  // Calls Razorpay's GET /v1/payments/:id endpoint
  const payment = await razorpay.payments.fetch(paymentId);
  return payment;
};

// ─────────────────────────────────────────────
// SERVICE: issueRazorpayRefund
// Issues a full or partial refund for a payment
// Called if a user requests a refund or payment verification fails
// after payment was already captured
//
// @param {string} paymentId   - Razorpay payment ID to refund
// @param {number} amount      - Amount to refund in paise (optional, defaults to full)
// @returns {object}           - Razorpay refund object
// ─────────────────────────────────────────────
export const issueRazorpayRefund = async (paymentId, amount = null) => {
  const refundOptions = {
    speed: "normal", // "normal" (5-7 days) or "optimum" (instant, higher fee)
  };

  // If amount specified → partial refund, otherwise full refund
  if (amount) {
    refundOptions.amount = amount; // in paise
  }

  const refund = await razorpay.payments.refund(paymentId, refundOptions);
  return refund;
};

// ─────────────────────────────────────────────
// SERVICE: calculatePremiumExpiry
// Calculates the exact date premium expires based on plan duration
// Handles the case where user is already premium and extending their plan
// (adds duration on top of existing expiry instead of resetting from today)
//
// @param {Date|null} currentExpiry  - User's current premiumExpiresAt from DB
// @param {string} plan              - "monthly" or "yearly"
// @returns {Date}                   - New expiry date
// ─────────────────────────────────────────────
export const calculatePremiumExpiry = (currentExpiry, plan) => {
  const { duration } = PLANS[plan];

  // If user is already premium and not expired → extend from their current expiry
  // If user is free or expired → start from today
  const baseDate =
    currentExpiry && new Date(currentExpiry) > new Date()
      ? new Date(currentExpiry) // extend existing premium
      : new Date();              // start fresh from today

  // Add the plan duration in days
  baseDate.setDate(baseDate.getDate() + duration);

  return baseDate;
};

// ─────────────────────────────────────────────
// SERVICE: formatAmount
// Converts paise to rupees for display in UI
// @param {number} paise  - Amount in paise
// @returns {string}      - Formatted string e.g. "₹499.00"
// ─────────────────────────────────────────────
export const formatAmount = (paise) => {
  const rupees = paise / 100;
  return `₹${rupees.toFixed(2)}`;
};