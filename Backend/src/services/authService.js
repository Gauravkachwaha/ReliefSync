import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import userRepository from "../repositories/userRepository.js";
import ngoRepository from "../repositories/ngoRepository.js";
import crypto from "crypto";
import { getJwtSecrets } from "../config/jwtConfig.js";
import { logger } from "../utils/logger.js";

// Computed on first use, at the same cost factor as registered passwords.
let dummyPasswordHash = null;

function getDummyPasswordHash() {
  dummyPasswordHash ??= bcrypt.hashSync("timing-placeholder", 10);
  return dummyPasswordHash;
}

const { accessSecret: JWT_SECRET, refreshSecret: JWT_REFRESH_SECRET } = getJwtSecrets();
const MAX_REFRESH_SESSIONS = 5;

class AuthService {
  createAccessToken(user) {
    const payload = {
      id: user._id,
      role: user.role,
    };

    // Super Admin has no NGO. Admin, coordinator, and volunteer do.
    if (user.role !== "super_admin" && user.ngoId) {
      payload.ngoId = user.ngoId._id || user.ngoId;
    }

    return jwt.sign(payload, JWT_SECRET, {
      expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || "15m",
    });
  }

  createRefreshToken(user) {
    return jwt.sign(
      { id: user._id, type: "refresh", jti: crypto.randomUUID() },
      JWT_REFRESH_SECRET,
      { expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || "7d" },
    );
  }

  hashRefreshToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  async issueTokenPair(user) {
    const accessToken = this.createAccessToken(user);
    const refreshToken = this.createRefreshToken(user);
    await userRepository.addRefreshTokenHash(
      user._id,
      this.hashRefreshToken(refreshToken),
      MAX_REFRESH_SESSIONS,
    );

    return { accessToken, refreshToken };
  }

  async registerNgo(ngoData, adminData) {
    const conflict = (message) => {
      const error = new Error(message);
      error.status = 409;
      return error;
    };

    if (await ngoRepository.findByEmail(ngoData.email)) {
      throw conflict("NGO with this email already exists");
    }

    if (await userRepository.findByEmail(adminData.email)) {
      throw conflict("An account with this email already exists");
    }

    let ngo;

    try {
      ngo = await ngoRepository.create(ngoData);

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(adminData.password, salt);

      const admin = await userRepository.create({
        ...adminData,
        password: hashedPassword,
        role: "admin",
        ngoId: ngo._id,
      });

      ngo.createdBy = admin._id;
      await ngo.save();

      const { accessToken: token, refreshToken } = await this.issueTokenPair(admin);

      return { ngo, admin, token, refreshToken };
    } catch (error) {
      // Compensate so a failed registration never leaves an orphan NGO behind
      // (for example when two requests race past the pre-checks above).
      if (ngo) {
        await ngoRepository.deleteById(ngo._id).catch(() => {});
        await userRepository.deleteByNgoId(ngo._id).catch(() => {});
      }

      if (error?.code === 11000) {
        throw conflict("An account or NGO with this email already exists");
      }
      throw error;
    }
  }

  async login(email, password) {
    const user = await userRepository.findByEmail(email);

    if (!user || !user.isActive) {
      // Spend the same bcrypt time as a real check so response timing does not
      // reveal which emails have accounts.
      await bcrypt.compare(password, getDummyPasswordHash());

      const error = new Error("Invalid credentials");
      error.status = 401;
      throw error;
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      const error = new Error("Invalid credentials");
      error.status = 401;
      throw error;
    }

    const { accessToken: token, refreshToken } = await this.issueTokenPair(user);

    return {
      user,
      token,
      refreshToken,
    };
  }

  async refresh(rawToken) {
    if (!rawToken) {
      const error = new Error("Refresh token is required");
      error.status = 401;
      throw error;
    }

    let payload;
    try {
      payload = jwt.verify(rawToken, JWT_REFRESH_SECRET);
    } catch {
      const error = new Error("Invalid or expired refresh token");
      error.status = 401;
      throw error;
    }

    if (payload.type !== "refresh") {
      const error = new Error("Invalid refresh token");
      error.status = 401;
      throw error;
    }

    const user = await userRepository.findById(payload.id);
    const oldHash = this.hashRefreshToken(rawToken);
    if (!user || !user.isActive) {
      const error = new Error("Refresh token has been revoked");
      error.status = 401;
      throw error;
    }

    const token = this.createAccessToken(user);
    const refreshToken = this.createRefreshToken(user);
    const rotatedUser = await userRepository.rotateRefreshTokenHash(
      user._id,
      oldHash,
      this.hashRefreshToken(refreshToken),
      MAX_REFRESH_SESSIONS,
    );
    if (!rotatedUser) {
      // A valid JWT whose hash is no longer stored was already used. Treat it as
      // stolen: every session of this account ends, so the attacker's copy and the
      // victim's current session both need a fresh login.
      await userRepository.clearRefreshTokenHashes(user._id);
      logger.warn({ userId: String(user._id) }, "security.refresh_reuse: all sessions revoked");

      const error = new Error("Refresh token has been revoked");
      error.status = 401;
      throw error;
    }
    return { user: rotatedUser, token, refreshToken };
  }

  async revokeRefreshToken(rawToken) {
    if (!rawToken) return;
    try {
      const payload = jwt.verify(rawToken, JWT_REFRESH_SECRET, { ignoreExpiration: true });
      const tokenHash = this.hashRefreshToken(rawToken);
      await userRepository.removeRefreshTokenHash(payload.id, tokenHash);
    } catch {
      // Logout remains idempotent even for malformed/expired cookies.
    }
  }

  verifyToken(token) {
    if (!token) {
      throw new Error("No token provided");
    }

    return jwt.verify(token, JWT_SECRET);
  }
}

export default new AuthService();
