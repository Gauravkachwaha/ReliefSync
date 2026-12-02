import authService from "../services/authService.js";
import accountRecoveryService from "../services/accountRecoveryService.js";
import { AppError } from "../utils/AppError.js";

const REFRESH_COOKIE = "reliefsync_refresh";
const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/api/auth",
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

const readCookie = (req, name) => {
  const cookie = req.headers.cookie || "";
  const entry = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
};

const sendAuthResult = (res, result, status = 200, message = "Login successful") => {
  const { refreshToken, ...publicResult } = result;
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
  return res.status(status).json({ success: true, message, data: publicResult });
};

const registerNgo = async (req, res) => {
  const { ngo, admin } = req.body;
  const result = await authService.registerNgo(ngo, admin);

  return sendAuthResult(res, result, 201, "NGO and Admin account created successfully");
};

const login = async (req, res) => {
  const { email, password } = req.body;
  const result = await authService.login(email, password);

  return sendAuthResult(res, result);
};

const refresh = async (req, res, next) => {
  try {
    const result = await authService.refresh(readCookie(req, REFRESH_COOKIE));
    return sendAuthResult(res, result, 200, "Token refreshed");
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
    // Token library messages ("jwt expired", ...) are not for clients.
    return next(err.status ? err : AppError.unauthenticated("Invalid or expired refresh token"));
  }
};

const logout = async (req, res) => {
  await authService.revokeRefreshToken(readCookie(req, REFRESH_COOKIE));
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
  return res.json({ success: true, message: "Logged out successfully" });
};

// Same answer whether or not the address is registered.
const forgotPassword = async (req, res) => {
  await accountRecoveryService.requestPasswordReset(req.body.email);
  res.json({ success: true, message: "If that email has an account, a reset link is on its way." });
};

const resetPassword = async (req, res) => {
  await accountRecoveryService.resetPassword(req.body.token, req.body.password);
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
  res.json({ success: true, message: "Password updated. Please log in with the new password." });
};

const sendVerification = async (req, res) => {
  const { alreadyVerified } = await accountRecoveryService.sendVerificationEmail(req.user.id);
  res.json({ success: true, message: alreadyVerified ? "Your email is already verified." : "Verification email sent.", data: { alreadyVerified } });
};

const verifyEmail = async (req, res) => {
  await accountRecoveryService.verifyEmail(req.body.token);
  res.json({ success: true, message: "Email verified." });
};

export { registerNgo, login, refresh, logout, forgotPassword, resetPassword, sendVerification, verifyEmail };
