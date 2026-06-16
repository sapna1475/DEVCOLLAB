import mongoose from "mongoose";

// ─────────────────────────────────────────────
// PAYMENT SCHEMA
// Tracks every Razorpay payment attempt — successful or failed
//
// Razorpay payment flow:
// 1. Backend creates an ORDER → gets razorpayOrderId
// 2. Frontend opens Razorpay checkout modal
// 3. User pays → Razorpay sends razorpayPaymentId + razorpaySignature to frontend
// 4. Frontend sends these to our backend for VERIFICATION
// 5. Backend verifies signature → marks payment as "paid" → upgrades user to premium
// ─────────────────────────────────────────────
const paymentSchema = new mongoose.Schema(
  {
    // Which user made this payment
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Created by Razorpay when we call orders.create()
    // Used to track the payment session end-to-end
    razorpayOrderId: {
      type: String,
      required: true,
    },

    // Returned by Razorpay after successful payment
    // null until the payment is completed by the user
    razorpayPaymentId: {
      type: String,
      default: null,
    },

    // HMAC signature returned by Razorpay after payment
    // We verify this on the backend to confirm the payment is genuine
    // This prevents someone from faking a successful payment
    razorpaySignature: {
      type: String,
      default: null,
    },

    // Payment amount in PAISE (Indian smallest currency unit)
    // ₹499 = 49900 paise, ₹999 = 99900 paise
    // Razorpay always works in paise, never rupees
    amount: {
      type: Number,
      required: true,
    },

    currency: {
      type: String,
      default: "INR", // Indian Rupees
    },

    // Payment lifecycle status
    // "created"  → order created, waiting for user to pay
    // "paid"     → payment verified successfully, premium activated
    // "failed"   → payment failed or verification failed
    status: {
      type: String,
      enum: ["created", "paid", "failed"],
      default: "created",
    },

    // Which plan the user bought
    plan: {
      type: String,
      enum: ["monthly", "yearly"],
      required: true,
    },

    // How many days of premium this payment grants
    // monthly → 30 days, yearly → 365 days
    // Stored here so we can calculate premiumExpiresAt in the User model
    premiumDuration: {
      type: Number,
      required: true,
    },
  },
  {
    // createdAt = when the order was initiated
    // updatedAt = when status last changed (e.g. created → paid)
    timestamps: true,
  }
);

// ─────────────────────────────────────────────
// STATIC METHOD — Get payment summary for a user
// Usage: const history = await Payment.getUserPaymentHistory(userId)
// Returns all payments sorted by newest first
// ─────────────────────────────────────────────
paymentSchema.statics.getUserPaymentHistory = async function (userId) {
  return await this.find({ user: userId })
    .sort({ createdAt: -1 }) // newest first
    .select("-razorpaySignature"); // never expose signature to frontend
};

export default mongoose.model("Payment", paymentSchema);