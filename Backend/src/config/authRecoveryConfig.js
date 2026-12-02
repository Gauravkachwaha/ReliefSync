const positiveInt = (name, fallback, max) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value >= 1 ? Math.min(value, max) : fallback;
};

export function getAuthRecoveryConfig() {
  const frontend = (process.env.FRONTEND_URL || "").split(",").map((v) => v.trim()).find(Boolean);

  return {
    resetTtlMinutes: positiveInt("PASSWORD_RESET_TTL_MINUTES", 30, 24 * 60),
    verifyTtlHours: positiveInt("EMAIL_VERIFY_TTL_HOURS", 24, 24 * 7),
    // Reset requests per account per hour that actually send mail; extra ones are silently ignored.
    maxRequestsPerHour: positiveInt("PASSWORD_RESET_MAX_PER_HOUR", 3, 20),
    // Where the emailed links point (the first FRONTEND_URL entry).
    appUrl: (frontend || "http://localhost:5173").replace(/\/+$/, ""),
    // Per-IP limit on the unauthenticated recovery endpoints.
    ipLimitMax: positiveInt("AUTH_RECOVERY_RATE_LIMIT_MAX", 5, 10000),
  };
}
