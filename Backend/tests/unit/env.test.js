import { describe, expect, it, vi } from "vitest";

import { assertEnvironment, validateEnvironment } from "../../src/config/env.js";

const valid = { MONGO_URL: "mongodb://localhost/x", JWT_SECRET: "a" };
const production = {
  ...valid,
  NODE_ENV: "production",
  JWT_REFRESH_SECRET: "b",
  AI_SERVICE_URL: "http://ai:8000",
  AI_SERVICE_API_KEY: "k",
  FRONTEND_URL: "https://app.example.org",
};

describe("validateEnvironment", () => {
  it("accepts a minimal development environment", () => {
    expect(validateEnvironment(valid)).toEqual([]);
  });

  it("accepts a complete production environment", () => {
    expect(validateEnvironment(production)).toEqual([]);
  });

  it("lists every problem at once without echoing values", () => {
    const problems = validateEnvironment({ MONGO_URL: "not a url", PORT: "99999", JWT_SECRET: "", AI_SERVICE_URL: "ftp://x" });

    expect(problems).toEqual(
      expect.arrayContaining([
        "MONGO_URL must be a mongodb:// or mongodb+srv:// URL",
        "PORT must be an integer from 1 to 65535",
        "JWT_SECRET is required",
        "AI_SERVICE_URL must be a valid URL",
      ]),
    );
    expect(problems.join()).not.toContain("not a url");
  });

  it("requires production-only settings", () => {
    const problems = validateEnvironment({ ...valid, NODE_ENV: "production" });

    expect(problems.join("\n")).toMatch(/JWT_REFRESH_SECRET must be set/);
    expect(problems).toEqual(
      expect.arrayContaining(["AI_SERVICE_URL is required in production", "AI_SERVICE_API_KEY is required in production"],),
    );
  });

  it("allows FRONTEND_URL to be unset so the first deploy can start", () => {
    const { FRONTEND_URL, ...withoutFrontend } = production;
    void FRONTEND_URL;
    expect(validateEnvironment(withoutFrontend)).toEqual([]);
  });

  it("rejects a malformed FRONTEND_URL entry", () => {
    expect(validateEnvironment({ ...production, FRONTEND_URL: "https://a.example.org, not-a-url" })).toEqual([
      "FRONTEND_URL must be a comma-separated list of http(s) URLs",
    ]);
    expect(validateEnvironment({ ...production, FRONTEND_URL: "https://a.example.org,https://b.example.org" })).toEqual([]);
  });

  it("assertEnvironment exits non-zero and logs the problems", () => {
    const exit = vi.fn();
    const log = vi.fn();

    assertEnvironment({}, { env: {}, exit, log });

    expect(exit).toHaveBeenCalledWith(1);
    expect(log.mock.calls[0][0]).toContain("MONGO_URL is required");
  });

  it("assertEnvironment is silent for a valid environment", () => {
    const exit = vi.fn();
    assertEnvironment({}, { env: valid, exit, log: vi.fn() });
    expect(exit).not.toHaveBeenCalled();
  });
});
