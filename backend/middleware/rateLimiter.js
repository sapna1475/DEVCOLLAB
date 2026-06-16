import rateLimit from "express-rate-limit";

// General rate limiter applied to ALL routes via server.js
// Prevents brute force and DDoS attacks on any endpoint
export const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minute window
  max: 100,                  // max 100 requests per IP per window
  standardHeaders: true,     // send rate limit info in RateLimit-* headers
  legacyHeaders: false,      // disable X-RateLimit-* headers (old format)
  message: {
    message: "Too many requests from this IP, please try again after 15 minutes",
  },
});

// Stricter limiter specifically for auth routes (login, register)
// Prevents brute force password attacks
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minute window
  max: 10,                   // only 10 attempts per IP per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many login attempts, please try again after 15 minutes",
  },
});

// Limiter for payment routes
// Prevents abuse of Razorpay order creation endpoint
export const paymentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour window
  max: 20,                   // max 20 payment attempts per IP per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many payment requests, please try again after an hour",
  },
});