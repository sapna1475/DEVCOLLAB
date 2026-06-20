import Payment from "../models/Payment.js";
import User from "../models/User.js";
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  calculatePremiumExpiry,
  PLANS,
} from "../services/razorpayService.js";

// ─────────────────────────────────────────────
// @route   POST /api/payment/create-order
// @access  Private
// @desc    Step 1 of Razorpay flow — create an order on Razorpay servers
//          Returns an order_id that the frontend uses to open the checkout modal
// ─────────────────────────────────────────────
export const createOrder = async (req, res) => {
  try {
    const { plan } = req.body;

    if (!PLANS[plan]) {
      return res.status(400).json({ message: "Invalid plan. Choose monthly or yearly." });
    }

    // Delegate to service — cleaner than calling Razorpay directly in controller
    const razorpayOrder = await createRazorpayOrder(plan, req.user._id);

    // Save order to our DB
    await Payment.create({
      user: req.user._id,
      razorpayOrderId: razorpayOrder.id,
      amount: PLANS[plan].amount,
      plan,
      premiumDuration: PLANS[plan].duration,
      status: "created",
    });

    res.status(201).json({
      success: true,
      orderId: razorpayOrder.id,
      amount: PLANS[plan].amount,
      currency: "INR",
      keyId: process.env.RAZORPAY_KEY_ID,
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

    // Delegate signature verification to service
    // timingSafeEqual used internally — safe against timing attacks
    const isValid = verifyRazorpaySignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature
    );

    if (!isValid) {
      await Payment.findOneAndUpdate({ razorpayOrderId }, { status: "failed" });
      return res.status(400).json({ message: "Payment verification failed" });
    }

    // Fetch and update payment record
    const payment = await Payment.findOne({ razorpayOrderId });
    if (!payment) {
      return res.status(404).json({ message: "Payment record not found" });
    }

    payment.razorpayPaymentId = razorpayPaymentId;
    payment.razorpaySignature = razorpaySignature;
    payment.status = "paid";
    await payment.save();

    // Fetch user to check if already premium (for extension logic)
    const user = await User.findById(payment.user);

    // Service handles extension vs fresh start correctly
    const premiumExpiresAt = calculatePremiumExpiry(
      user.premiumExpiresAt,
      payment.plan
    );

    // Activate premium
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