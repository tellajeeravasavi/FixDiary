import { Router } from "express";
import jwt from "jsonwebtoken";
import { asyncHandler } from "../middleware/asyncHandler.js";
import User from "../models/User.js";

const router = Router();

function getCredentials(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Request body must be an object");
    error.status = 400;
    throw error;
  }

  const { email, password } = body;
  if (typeof email !== "string" || typeof password !== "string") {
    const error = new Error("Email and password are required");
    error.status = 400;
    throw error;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    const error = new Error("Enter a valid email address");
    error.status = 400;
    throw error;
  }

  const passwordBytes = Buffer.byteLength(password, "utf8");
  if (passwordBytes < 8 || passwordBytes > 72) {
    const error = new Error("Password must be between 8 and 72 bytes");
    error.status = 400;
    throw error;
  }

  return { email: normalizedEmail, password };
}

function createAuthResponse(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  const token = jwt.sign(
    { sub: user.id },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );

  return {
    token,
    user: {
      id: user.id,
      email: user.email
    }
  };
}

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const { email, password } = getCredentials(req.body);
    const user = await User.create({ email, passwordHash: password });
    res.status(201).json(createAuthResponse(user));
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = getCredentials(req.body);
    const user = await User.findOne({ email }).select("+passwordHash");

    if (!user || !(await user.verifyPassword(password))) {
      const error = new Error("Invalid email or password");
      error.status = 401;
      throw error;
    }

    res.status(200).json(createAuthResponse(user));
  })
);

export default router;
