import Razorpay from "razorpay";
import crypto from "crypto";
import Payment from "../models/Payment.js";
import User from "../models/User.js";

// ─────────────────────────────────────────────
// Initialize Razorpay client with API credentials
// This instance is used for all Razorpay API calls
// Key ID and Secret come from Razorpay dashboard
// ─────────────────────────────────────────────
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// Pricing config in paise (₹1 = 100 paise)
// Stored here so it's easy to update without touching controller logic
const PLANS = {
  monthly: { amount: 49900, duration: 30 },  // ₹499 for 30 days
  yearly:  { amount: 99900, duration: 365 }, // ₹999 for 365 days
};

// ─────────────────────────────────────────────
// @route   POST /api/payment/create-order
// @access  Private
// @desc    Step 1 of Razorpay flow — create an order on Razorpay servers
//          Returns an order_id that the frontend uses to open the checkout modal
// ─────────────────────────────────────────────
export const createOrder = async (req, res) => {
  try {
    const { plan } = req.body;

    // Validate plan type
    if (!PLANS[plan]) {
      return res.status(400).json({ message: "Invalid plan. Choose monthly or yearly." });
    }

    const { amount, duration } = PLANS[plan];

    // Create order on Razorpay — this registers the payment intent with Razorpay
    const razorpayOrder = await razorpay.orders.create({
      amount,          // in paise
      currency: "INR",
      receipt: `receipt_${req.user._id}_${Date.now()}`, // unique receipt ID
      notes: {
        userId: req.user._id.toString(),
        plan,
      },
    });

    // Save the order to our DB with status "created"
    // We'll update it to "paid" after verification
    const payment = await Payment.create({
      user: req.user._id,
      razorpayOrderId: razorpayOrder.id,
      amount,
      plan,
      premiumDuration: duration,
      status: "created",
    });

    // Send order details to frontend
    // Frontend uses razorpayOrderId + key_id to open the Razorpay checkout
    res.status(201).json({
      success: true,
      orderId: razorpayOrder.id,
      amount,
      currency: "INR",
      keyId: process.env.RAZORPAY_KEY_ID, // frontend needs this for checkout modal
      plan,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error creating payment order" });
  }
};

// ─────────────────────────────────────────────
// @route   POST /api/payment/verify
// @access  Private
// @desc    Step 2 of Razorpay flow — verify payment signature after user pays
//          Razorpay sends paymentId + signature to frontend after payment
//          Frontend forwards them here for server-side verification
//          Only after verification do we activate premium for the user
// ─────────────────────────────────────────────
export const verifyPayment = async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

    // ── SIGNATURE VERIFICATION ──
    // Razorpay signs the payment using HMAC-SHA256
    // We recreate the signature and compare it to what Razorpay sent
    // If they match → payment is genuine. If not → someone tampered with it.
    const body = razorpayOrderId + "|" + razorpayPaymentId;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpaySignature) {
      // Mark payment as failed in DB
      await Payment.findOneAndUpdate(
        { razorpayOrderId },
        { status: "failed" }
      );
      return res.status(400).json({ message: "Payment verification failed" });
    }

    // ── PAYMENT IS GENUINE ──
    // Find the payment record we created in createOrder
    const payment = await Payment.findOne({ razorpayOrderId });

    if (!payment) {
      return res.status(404).json({ message: "Payment record not found" });
    }

    // Update payment document with all IDs and mark as paid
    payment.razorpayPaymentId = razorpayPaymentId;
    payment.razorpaySignature = razorpaySignature;
    payment.status = "paid";
    await payment.save();

    // ── ACTIVATE PREMIUM ──
    // Calculate when premium expires based on plan duration
    const premiumExpiresAt = new Date();
    premiumExpiresAt.setDate(
      premiumExpiresAt.getDate() + payment.premiumDuration // add 30 or 365 days
    );

    // Update user to premium
    await User.findByIdAndUpdate(payment.user, {
      isPremium: true,
      premiumExpiresAt,
    });

    res.status(200).json({
      success: true,
      message: "Payment verified! Premium activated.",
      premiumExpiresAt,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error verifying payment" });
  }
};

// ─────────────────────────────────────────────
// @route   GET /api/payment/history
// @access  Private
// @desc    Get all past payments for the logged-in user
//          Displayed in the user's billing/subscription page
// ─────────────────────────────────────────────
export const getPaymentHistory = async (req, res) => {
  try {
    // Uses the static method defined in Payment model
    // Returns all payments sorted by newest first, signature excluded
    const payments = await Payment.getUserPaymentHistory(req.user._id);

    res.status(200).json({ success: true, payments });
  } catch (error) {
    res.status(500).json({ message: "Server error fetching payment history" });
  }
};

// ─────────────────────────────────────────────
// @route   GET /api/payment/status
// @access  Private
// @desc    Check if logged-in user's premium subscription is currently active
//          Frontend calls this to show/hide premium features
// ─────────────────────────────────────────────
export const getPremiumStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    // Use instance method from User model to check real-time expiry
    const isActive = user.isPremiumActive();

    // If premium has expired, auto-update their status in DB
    if (!isActive && user.isPremium) {
      user.isPremium = false;
      user.premiumExpiresAt = null;
      await user.save({ validateBeforeSave: false });
    }

    res.status(200).json({
      success: true,
      isPremium: isActive,
      premiumExpiresAt: user.premiumExpiresAt,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error checking premium status" });
  }
};