function getPositiveIntegerEnv(name, defaultValue, maxValue) {
  const value = Number.parseInt(process.env[name], 10);

  if (!Number.isInteger(value) || value < 1) {
    return defaultValue;
  }

  return Math.min(value, maxValue);
}

export function getAuthRateLimitConfig() {
  return {
    windowMs: 15 * 60 * 1000,
    // Defaults to 10 attempts per window per IP. Only raise it for tests.
    max: getPositiveIntegerEnv("AUTH_RATE_LIMIT_MAX", 10, 10000),
  };
}

export function getComplaintSubmissionRateLimitConfig() {
  return {
    windowMs: 15 * 60 * 1000,
    // Defaults to 5 submissions per window per IP. Only raise it for load tests.
    max: getPositiveIntegerEnv("PUBLIC_SUBMIT_RATE_LIMIT_MAX", 5, 1000000),
  };
}

export function getComplaintTrackingRateLimitConfig() {
  return {
    windowMs: 15 * 60 * 1000,
    // Defaults to 30 tracking requests per window per IP. Only raise it for load tests.
    max: getPositiveIntegerEnv("PUBLIC_TRACKING_RATE_LIMIT_MAX", 30, 1000000),
  };
}
