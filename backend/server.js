import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import roomRoutes from "./routes/room.js";
import codeRoutes from "./routes/code.js";
import paymentRoutes from "./routes/payment.js";
import { rateLimiter } from "./middleware/rateLimiter.js";
import { initSocket } from "./socket/socketHandler.js";

// Load environment variables from .env file into process.env
dotenv.config();

const app = express();

// Create a raw HTTP server wrapping Express
// We need this because Socket.io attaches to the HTTP server, not Express directly
const httpServer = http.createServer(app);

// ─────────────────────────────────────────────
// SOCKET.IO SETUP
// ─────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: {
    // Only allow connections from our React frontend
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    methods: ["GET", "POST"],
    credentials: true, // allow cookies/auth headers over socket
  },
});

// ─────────────────────────────────────────────
// GLOBAL MIDDLEWARE
// Applied to every incoming HTTP request
// ─────────────────────────────────────────────

// helmet() sets secure HTTP headers automatically
// Protects against XSS, clickjacking, sniffing attacks etc.
app.use(helmet());

// CORS — tells browsers which origins are allowed to call our API
// credentials: true allows JWT cookies and Authorization headers
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

// Parse incoming JSON request bodies (req.body)
app.use(express.json());

// Parse URL-encoded form data (for form submissions)
app.use(express.urlencoded({ extended: true }));

// Global rate limiter — max 100 requests per IP per 15 minutes
// Defined in middleware/rateLimiter.js
app.use(rateLimiter);

// ─────────────────────────────────────────────
// ROUTES
// Each route group is prefixed with /api/<resource>
// The actual route handlers live in /routes/*.js
// ─────────────────────────────────────────────
app.use("/api/auth", authRoutes);       // register, login, logout, refresh token
app.use("/api/rooms", roomRoutes);      // create, join, manage rooms
app.use("/api/code", codeRoutes);       // save, fetch, snapshot code
app.use("/api/payment", paymentRoutes); // Razorpay order creation & verification

// Health check endpoint
// Used to verify server is alive (useful for deployment platforms like Render/Railway)
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// ─────────────────────────────────────────────
// GLOBAL ERROR HANDLER
// Catches any error passed via next(error) in controllers
// Must have 4 params for Express to treat it as an error handler
// ─────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(`❌ Error: ${err.message}`);
  res.status(err.statusCode || 500).json({
    message: err.message || "Internal Server Error",
    // Only show stack trace in development for debugging
    stack: process.env.NODE_ENV === "development" ? err.stack : undefined,
  });
});

// ─────────────────────────────────────────────
// SOCKET.IO INITIALIZATION
// Pass the io instance into our socket handler
// All real-time events (code sync, cursor, chat) are managed there
// ─────────────────────────────────────────────
initSocket(io);

// ─────────────────────────────────────────────
// START SERVER
// Connect to MongoDB first, then start listening
// If DB connection fails, the server won't start
// ─────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  httpServer.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
  });
});

// Export io so other files (e.g. controllers) can emit socket events directly
export { io };