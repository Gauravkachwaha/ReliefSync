import authService from "../services/authService.js";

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

const badRequest = (message) => {
  const error = new Error(message);
  error.status = 400;
  return error;
};

// Reads one bounded string field. Rejects objects/arrays so operator payloads
// such as { "$ne": null } can never reach a query.
const readString = (source, key, { required = false, max = 200, min = 0, trim = true } = {}) => {
  const value = source[key];

  if (value === undefined || value === null || value === "") {
    if (required) throw badRequest(`${key} is required`);
    return undefined;
  }

  if (typeof value !== "string") throw badRequest(`${key} must be a string`);

  // Passwords are never trimmed, so they match what login compares.
  const trimmed = trim ? value.trim() : value;
  if (required && !trimmed.trim()) throw badRequest(`${key} is required`);
  if (trimmed.length < min) throw badRequest(`${key} must be at least ${min} characters`);
  if (trimmed.length > max) throw badRequest(`${key} must be at most ${max} characters`);

  return trimmed;
};

const compact = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));

// Only these fields can come from the client. verificationStatus, createdBy,
// role, isActive and impact fields are server-controlled and never copied.
const pickRegistrationInput = (body) => {
  const { ngo, admin } = body || {};
  const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

  if (!isObject(ngo) || !isObject(admin)) {
    throw badRequest("NGO and admin data are required");
  }

  return {
    ngo: compact({
      name: readString(ngo, "name", { required: true, max: 150 }),
      email: readString(ngo, "email", { required: true, max: 254 }),
      phone: readString(ngo, "phone", { max: 30 }),
      address: readString(ngo, "address", { max: 300 }),
      website: readString(ngo, "website", { max: 200 }),
    }),
    admin: {
      name: readString(admin, "name", { required: true, max: 120 }),
      email: readString(admin, "email", { required: true, max: 254 }),
      password: readString(admin, "password", { required: true, min: 8, max: 128, trim: false }),
    },
  };
};

const registerNgo = async (req, res, next) => {
  try {
    const { ngo, admin } = pickRegistrationInput(req.body);

    const result = await authService.registerNgo(ngo, admin);

    return sendAuthResult(res, result, 201, "NGO and Admin account created successfully");
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
      });
    }
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const result = await authService.login(email, password);

    return sendAuthResult(res, result);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
      });
    }
    next(err);
  }
};

const refresh = async (req, res) => {
  try {
    const result = await authService.refresh(readCookie(req, REFRESH_COOKIE));
    return sendAuthResult(res, result, 200, "Token refreshed");
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
    return res.status(err.status || 401).json({ success: false, message: err.message });
  }
};

const logout = async (req, res) => {
  await authService.revokeRefreshToken(readCookie(req, REFRESH_COOKIE));
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
  return res.json({ success: true, message: "Logged out successfully" });
};

// Named exports as you wanted
export { registerNgo, login, refresh, logout };
