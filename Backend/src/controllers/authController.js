import authService from "../services/authService.js";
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

// Named exports as you wanted
export { registerNgo, login, refresh, logout };
