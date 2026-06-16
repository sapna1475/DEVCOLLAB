import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// ─────────────────────────────────────────────
// USER SCHEMA
// Represents a registered user in the platform
// Handles authentication, premium status, and refresh tokens
// ─────────────────────────────────────────────
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true, // removes accidental leading/trailing spaces
      maxlength: [50, "Name cannot exceed 50 characters"],
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,       // no two users can share an email
      lowercase: true,    // always store email in lowercase for consistency
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email address"],
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false,
      // select: false means password is NEVER returned in query results by default
      // You must explicitly do User.findById(id).select("+password") to get it
    },

    avatar: {
      type: String,
      default: "", // URL to profile picture, empty string if not set
    },

    // Platform-level role (not to be confused with room-level roles in RBAC)
    // "admin" can access admin-only routes, "user" is a regular member
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },

    // Premium subscription status
    // Checked before allowing access to premium features (larger rooms, etc.)
    isPremium: {
      type: Boolean,
      default: false,
    },

    // When the premium subscription expires
    // null means free user, a future date means active premium
    premiumExpiresAt: {
      type: Date,
      default: null,
    },

    // Stores the hashed refresh token
    // Used to issue new access tokens without requiring re-login
    // select: false so it's never accidentally exposed in API responses
    refreshToken: {
      type: String,
      select: false,
    },
  },
  {
    // Automatically adds createdAt and updatedAt fields to every document
    timestamps: true,
  }
);

// ─────────────────────────────────────────────
// PRE-SAVE HOOK — Hash password before saving
// Runs automatically before every .save() call
// Only hashes if the password field was actually modified
// This prevents double-hashing on unrelated updates (e.g. updating avatar)
// ─────────────────────────────────────────────
userSchema.pre("save", async function (next) {
  // "this" refers to the current user document being saved
  if (!this.isModified("password")) return next();

  // bcrypt salt rounds = 12 (higher = more secure but slower)
  // 12 is a good production balance between speed and security
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// ─────────────────────────────────────────────
// INSTANCE METHOD — Compare passwords
// Called during login to check if entered password matches the stored hash
// Usage: const isMatch = await user.comparePassword(enteredPassword)
// ─────────────────────────────────────────────
userSchema.methods.comparePassword = async function (candidatePassword) {
  // bcrypt.compare handles the hashing internally — never compare plain text
  return await bcrypt.compare(candidatePassword, this.password);
};

// ─────────────────────────────────────────────
// INSTANCE METHOD — Check if premium is still active
// Usage: const active = user.isPremiumActive()
// Useful to auto-expire premium even if a cron job hasn't run yet
// ─────────────────────────────────────────────
userSchema.methods.isPremiumActive = function () {
  if (!this.isPremium) return false;
  if (!this.premiumExpiresAt) return false;
  return new Date() < new Date(this.premiumExpiresAt);
};

export default mongoose.model("User", userSchema);