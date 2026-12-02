import mongoose from "mongoose";

export const AUTH_TOKEN_PURPOSES = ["PASSWORD_RESET", "EMAIL_VERIFY"];

// Single-use, short-lived tokens for password reset and email verification.
// Only the SHA-256 hash is stored: a database leak cannot be replayed as a link.
const authTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    purpose: { type: String, enum: AUTH_TOKEN_PURPOSES, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    // Set atomically when the token is spent; a spent token never works again.
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// MongoDB removes expired documents on its own.
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
// Backs the per-account "how many requested recently" throttle.
authTokenSchema.index({ userId: 1, purpose: 1, createdAt: -1 });

const AuthToken = mongoose.model("AuthToken", authTokenSchema);

export default AuthToken;
