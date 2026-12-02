import express from "express";
import rateLimit from "express-rate-limit";
import { getAuthRateLimitConfig } from "../config/rateLimitConfig.js";
import validate from "../middlewares/validate.js";
import { loginBody, registerNgoBody } from "../validators/auth.js";
import { registerNgo, login, refresh, logout } from "../controllers/authController.js";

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

router.post("/register-ngo", authenticationLimiter, validate({ body: registerNgoBody }), registerNgo);
router.post("/login", authenticationLimiter, validate({ body: loginBody }), login);
router.post("/refresh", authenticationLimiter, refresh);
router.post("/logout", logout);

export default router;
