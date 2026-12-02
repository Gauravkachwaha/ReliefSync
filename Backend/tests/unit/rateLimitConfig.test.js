import { afterEach, describe, expect, it } from "vitest";

import {
  getAuthRateLimitConfig,
  getComplaintSubmissionRateLimitConfig,
  getComplaintTrackingRateLimitConfig,
} from "../../src/config/rateLimitConfig.js";

const KEYS = ["PUBLIC_SUBMIT_RATE_LIMIT_MAX", "PUBLIC_TRACKING_RATE_LIMIT_MAX"];

describe("public complaint rate limit config", () => {
  const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  it("keeps the strict production defaults when unset", () => {
    for (const key of KEYS) delete process.env[key];

    expect(getComplaintSubmissionRateLimitConfig()).toEqual({ windowMs: 900000, max: 5 });
    expect(getComplaintTrackingRateLimitConfig()).toEqual({ windowMs: 900000, max: 30 });
  });

  it("accepts an override and ignores invalid values", () => {
    process.env.PUBLIC_SUBMIT_RATE_LIMIT_MAX = "5000";
    process.env.PUBLIC_TRACKING_RATE_LIMIT_MAX = "-3";

    expect(getComplaintSubmissionRateLimitConfig().max).toBe(5000);
    expect(getComplaintTrackingRateLimitConfig().max).toBe(30);
  });

  it("does not change the auth limiter", () => {
    expect(getAuthRateLimitConfig().windowMs).toBe(900000);
  });
});
