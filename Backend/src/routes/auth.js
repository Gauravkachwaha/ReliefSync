import express from "express";
import rateLimit from "express-rate-limit";
import { getAuthRateLimitConfig } from "../config/rateLimitConfig.js";
import { getAuthRecoveryConfig } from "../config/authRecoveryConfig.js";
import protect from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.js";
import { forgotPasswordBody, loginBody, registerNgoBody, resetPasswordBody, verifyEmailBody } from "../validators/auth.js";
import { registerNgo, login, refresh, logout, forgotPassword, resetPassword, sendVerification, verifyEmail } from "../controllers/authController.js";

const router = express.Router();

const authenticationLimiter = rateLimit({
  ...getAuthRateLimitConfig(),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "RATE_LIMITED",
    message: "Too many authentication attempts. Please try again later.",
  },
});

// Recovery endpoints are unauthenticated and send mail, so they get their own, tighter limit per IP.
const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: getAuthRecoveryConfig().ipLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, code: "RATE_LIMITED", message: "Too many requests. Please try again later." },
});

router.post("/register-ngo", authenticationLimiter, validate({ body: registerNgoBody }), registerNgo);
router.post("/login", authenticationLimiter, validate({ body: loginBody }), login);
router.post("/refresh", authenticationLimiter, refresh);
router.post("/logout", logout);
router.post("/forgot-password", recoveryLimiter, validate({ body: forgotPasswordBody }), forgotPassword);
router.post("/reset-password", recoveryLimiter, validate({ body: resetPasswordBody }), resetPassword);
router.post("/verify-email", recoveryLimiter, validate({ body: verifyEmailBody }), verifyEmail);
router.post("/send-verification", protect, recoveryLimiter, sendVerification);

export default router;
