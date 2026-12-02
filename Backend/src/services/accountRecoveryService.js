import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import AuthToken from "../models/AuthToken.js";
import User from "../models/User.js";
import emailService from "./emailService.js";
import { getAuthRecoveryConfig } from "../config/authRecoveryConfig.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const INVALID_LINK = "This link is invalid or has expired. Request a new one.";

class AccountRecoveryService {
  assertDeliveryAvailable() {
    if (!emailService.isDeliveryAvailable()) {
      throw new AppError(503, "Email is not configured on this server, so we cannot send recovery links. Contact your administrator.");
    }
  }

  async issueToken(user, purpose, ttlMs) {
    const raw = crypto.randomBytes(32).toString("hex");
    await AuthToken.create({ userId: user._id, purpose, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + ttlMs) });
    return raw;
  }

  // Always resolves the same way whether or not the address has an account, and
  // does the mail work after the response, so neither the body nor the timing
  // reveals which addresses are registered.
  async requestPasswordReset(rawEmail) {
    this.assertDeliveryAvailable();

    // Work happens after the HTTP response is sent.
    setImmediate(() => {
      this.sendPasswordReset(rawEmail).catch((error) => logger.warn({ err: error.message }, "Password reset email failed"));
    });
  }

  async sendPasswordReset(rawEmail) {
    const { resetTtlMinutes, maxRequestsPerHour, appUrl } = getAuthRecoveryConfig();
    const user = await User.findOne({ email: String(rawEmail).toLowerCase().trim() }).select("email isActive");

    // Unknown or disabled account: do the same hashing work, send nothing.
    if (!user || !user.isActive) {
      hashToken(crypto.randomBytes(32).toString("hex"));
      return;
    }

    // Per-account throttle that never tells the caller: extra requests are ignored.
    const recent = await AuthToken.countDocuments({ userId: user._id, purpose: "PASSWORD_RESET", createdAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) } });
    if (recent >= maxRequestsPerHour) return;

    const token = await this.issueToken(user, "PASSWORD_RESET", resetTtlMinutes * 60 * 1000);
    await emailService.sendPasswordResetEmail(user.email, `${appUrl}/reset-password?token=${token}`, resetTtlMinutes);
  }

  // Spends the token with one atomic conditional update (a second use finds
  // nothing), sets the new password and signs the account out everywhere.
  async resetPassword(rawToken, newPassword) {
    const spent = await AuthToken.findOneAndUpdate(
      { tokenHash: hashToken(rawToken), purpose: "PASSWORD_RESET", usedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } },
      { returnDocument: "before" },
    );
    if (!spent) throw AppError.badRequest(INVALID_LINK);

    const hashed = await bcrypt.hash(newPassword, 10);
    const user = await User.findOneAndUpdate(
      { _id: spent.userId, isActive: true },
      // Clearing every refresh-token hash revokes all existing sessions.
      { $set: { password: hashed, refreshTokenHashes: [] } },
      { returnDocument: "after" },
    );
    if (!user) throw AppError.badRequest(INVALID_LINK);

    // Any other reset links still outstanding for this account die with this one.
    await AuthToken.updateMany({ userId: user._id, purpose: "PASSWORD_RESET", usedAt: null }, { $set: { usedAt: new Date() } });
  }

  async sendVerificationEmail(userId) {
    this.assertDeliveryAvailable();
    const { verifyTtlHours, appUrl, maxRequestsPerHour } = getAuthRecoveryConfig();
    const user = await User.findById(userId).select("email emailVerifiedAt isActive");
    if (!user || !user.isActive) throw AppError.unauthenticated();
    if (user.emailVerifiedAt) return { alreadyVerified: true };

    const recent = await AuthToken.countDocuments({ userId: user._id, purpose: "EMAIL_VERIFY", createdAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) } });
    if (recent >= maxRequestsPerHour) throw new AppError(429, "Too many verification emails. Please try again later.");

    const token = await this.issueToken(user, "EMAIL_VERIFY", verifyTtlHours * 60 * 60 * 1000);
    await emailService.sendEmailVerificationEmail(user.email, `${appUrl}/verify-email?token=${token}`, verifyTtlHours);
    return { alreadyVerified: false };
  }

  async verifyEmail(rawToken) {
    const spent = await AuthToken.findOneAndUpdate(
      { tokenHash: hashToken(rawToken), purpose: "EMAIL_VERIFY", usedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } },
      { returnDocument: "before" },
    );
    if (!spent) throw AppError.badRequest(INVALID_LINK);

    await User.updateOne({ _id: spent.userId, emailVerifiedAt: null }, { $set: { emailVerifiedAt: new Date() } });
  }
}

export { AccountRecoveryService };
export default new AccountRecoveryService();
