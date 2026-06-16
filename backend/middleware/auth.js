import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const protect = async (req, res, next) => {
  try {
    // 1. Pull token from Authorization header → "Bearer <token>"
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "No token provided, access denied" });
    }

    const token = authHeader.split(" ")[1]; // extract just the token part

    // 2. Verify the access token using our secret
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

    // 3. Find the user from DB using the ID embedded in the token
    //    We exclude password but we need the rest for RBAC and other checks
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    // 4. Attach user to request object so downstream middleware/controllers can use it
    req.user = user;

    next(); // pass control to the next middleware or controller
  } catch (error) {
    // Handle specific JWT errors with clear messages
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Token expired, please refresh" });
    }
    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({ message: "Invalid token" });
    }
    res.status(500).json({ message: "Server error in auth middleware" });
  }
};