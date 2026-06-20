import jwt from "jsonwebtoken";
import User from "../models/User.js";

// ─────────────────────────────────────────────
// HELPER — Generate Access Token
// Short-lived (15m) token sent with every API request
// Stored in memory on the frontend (NOT localStorage — XSS risk)
// ─────────────────────────────────────────────
const generateAccessToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES || "15m" }
  );
};

// ─────────────────────────────────────────────
// HELPER — Generate Refresh Token
// Long-lived (7d) token used ONLY to get new access tokens
// Stored in httpOnly cookie — JS cannot read it (XSS safe)
// Also saved to DB so we can invalidate it on logout
// ─────────────────────────────────────────────
const generateRefreshToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES || "7d" }
  );
};

// ─────────────────────────────────────────────
// HELPER — Send both tokens to client
// Access token → JSON response body (frontend stores in memory)
// Refresh token → httpOnly cookie (browser stores, JS can't touch it)
// ─────────────────────────────────────────────
const sendTokens = (res, user, statusCode) => {
  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);

  // Cookie settings — httpOnly prevents JS access (XSS protection)
  // secure: true means cookie only sent over HTTPS (enabled in production)
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict", // prevents CSRF attacks
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
  });

  // Remove sensitive fields before sending user data
  const userData = {
    _id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    role: user.role,
    isPremium: user.isPremium,
    premiumExpiresAt: user.premiumExpiresAt,
  };

  res.status(statusCode).json({
    success: true,
    accessToken, // frontend stores this in memory/state
    user: userData,
  });
};

// ─────────────────────────────────────────────
// @route   POST /api/auth/register
// @access  Public
// @desc    Create a new user account
// ─────────────────────────────────────────────
export const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Validate all required fields are present
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Please provide name, email and password" });
    }

    // Check if a user with this email already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "Email already registered" });
    }

    // Create user — password is hashed automatically via pre-save hook in User model
    const user = await User.create({ name, email, password });

    // Issue tokens immediately so user is logged in right after registering
    sendTokens(res, user, 201);
  } catch (error) {
    // Handle mongoose validation errors (e.g. invalid email format)
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ message: messages.join(", ") });
    }
    console.error("REGISTER ERROR:", error);
    res.status(500).json({ message: "Server error during registration" });
  }
};

// ─────────────────────────────────────────────
// @route   POST /api/auth/login
// @access  Public
// @desc    Login with email and password
// ─────────────────────────────────────────────
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Please provide email and password" });
    }

    // Explicitly select password since it has select: false in the schema
    // Without .select("+password") the password field won't be in the result
    const user = await User.findOne({ email }).select("+password");

    if (!user) {
      // Use vague message — don't tell attacker whether email exists or not
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Use the comparePassword method defined in User model
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Save refresh token to DB so we can invalidate it on logout
    const refreshToken = generateRefreshToken(user._id);
    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false }); // skip full validation on token update

    sendTokens(res, user, 200);
  } catch (error) {
    res.status(500).json({ message: "Server error during login" });
  }
};

// ─────────────────────────────────────────────
// @route   POST /api/auth/refresh
// @access  Public (uses httpOnly cookie)
// @desc    Issue a new access token using the refresh token
//          Called automatically by frontend when access token expires
// ─────────────────────────────────────────────
export const refreshAccessToken = async (req, res) => {
  try {
    // Read refresh token from httpOnly cookie (set during login/register)
    const token = req.cookies.refreshToken;

    if (!token) {
      return res.status(401).json({ message: "No refresh token found" });
    }

    // Verify the refresh token is valid and not tampered with
    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);

    // Find user and also select refreshToken (select: false in schema)
    const user = await User.findById(decoded.id).select("+refreshToken");

    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }

    // Check that the token in cookie matches what's stored in DB
    // This allows us to invalidate sessions by clearing the DB token on logout
    if (user.refreshToken !== token) {
      return res.status(401).json({ message: "Refresh token is invalid or revoked" });
    }

    // Issue a fresh access token (refresh token stays the same)
    const newAccessToken = generateAccessToken(user._id);

    res.status(200).json({
      success: true,
      accessToken: newAccessToken,
    });
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Refresh token expired, please login again" });
    }
    res.status(500).json({ message: "Server error during token refresh" });
  }
};

// ─────────────────────────────────────────────
// @route   POST /api/auth/logout
// @access  Private (requires valid access token)
// @desc    Logout user — clears cookie and invalidates refresh token in DB
// ─────────────────────────────────────────────
export const logout = async (req, res) => {
  try {
    // Clear the refresh token from DB — prevents reuse even if cookie is stolen
    await User.findByIdAndUpdate(req.user._id, { refreshToken: null });

    // Clear the httpOnly cookie from browser
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });

    res.status(200).json({ success: true, message: "Logged out successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error during logout" });
  }
};

// ─────────────────────────────────────────────
// @route   GET /api/auth/me
// @access  Private
// @desc    Get the currently logged-in user's profile
//          Frontend calls this on app load to restore user session
// ─────────────────────────────────────────────
export const getMe = async (req, res) => {
  try {
    // req.user is attached by the protect middleware
    // We re-fetch to ensure we have the latest data from DB
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json({ success: true, user });
  } catch (error) {
    res.status(500).json({ message: "Server error fetching profile" });
  }
};

// ─────────────────────────────────────────────
// @route   PATCH /api/auth/update-profile
// @access  Private
// @desc    Update name or avatar — password update handled separately
// ─────────────────────────────────────────────
export const updateProfile = async (req, res) => {
  try {
    const { name, avatar } = req.body;

    // Only allow updating safe fields — never update role or isPremium from here
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { name, avatar },
      {
        new: true,           // return the updated document
        runValidators: true, // run schema validators on update
      }
    );

    res.status(200).json({ success: true, user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: "Server error updating profile" });
  }
};

// ─────────────────────────────────────────────
// @route   PATCH /api/auth/change-password
// @access  Private
// @desc    Change password after verifying current password
// ─────────────────────────────────────────────
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Please provide current and new password" });
    }

    // Fetch user with password explicitly since it's select: false
    const user = await User.findById(req.user._id).select("+password");

    // Verify current password before allowing change
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }

    // Set new password — pre-save hook will hash it automatically
    user.password = newPassword;
    await user.save();

    res.status(200).json({ success: true, message: "Password changed successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error changing password" });
  }
};