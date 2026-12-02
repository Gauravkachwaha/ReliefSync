import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, inject, vi } from "vitest";

const setupDir = path.dirname(fileURLToPath(import.meta.url));

// Environment must be set before the app (and services that read
// process.env at import time) is imported by a test file.
Object.assign(process.env, {
  NODE_ENV: "test",
  // Never load Backend/.env during tests.
  DOTENV_CONFIG_PATH: path.join(setupDir, ".env.test-does-not-exist"),
  DOTENV_CONFIG_QUIET: "true",

  // The production default (10 per window) would trip over many auth tests.
  AUTH_RATE_LIMIT_MAX: "1000",
  AUTH_RECOVERY_RATE_LIMIT_MAX: "1000",
  PUBLIC_SUBMIT_RATE_LIMIT_MAX: "100000",
  PUBLIC_TRACKING_RATE_LIMIT_MAX: "100000",

  JWT_SECRET: "test-access-secret",
  JWT_REFRESH_SECRET: "test-refresh-secret",
  ACCESS_TOKEN_EXPIRES_IN: "15m",
  REFRESH_TOKEN_EXPIRES_IN: "7d",

  // External dependencies are disabled or unreachable; tests opt in to fakes.
  BULLMQ_ENABLED: "false",
  BACKEND_REDIS_CACHE_ENABLED: "false",
  AI_SERVICE_URL: "http://127.0.0.1:9",
  AI_SERVICE_API_KEY: "test-service-key",
  AI_SERVICE_TIMEOUT_MS: "200",
  OPENAI_API_KEY: "",
  EMAIL_USER: "",
  EMAIL_PASS: "",
  NOTIFICATION_DEFAULT_CHANNEL: "CONSOLE",
  PUBLIC_TRACKING_BASE_URL: "http://localhost:5173",
});

const assertLocalMongo = (uri) => {
  const { hostname } = new URL(uri);

  if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(hostname)) {
    throw new Error(`Refusing to run tests against non-local MongoDB host: ${hostname}`);
  }
};

if (!process.env.TEST_VERBOSE) {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
}

beforeAll(async () => {
  const uri = inject("mongoUri");
  assertLocalMongo(uri);

  await mongoose.connect(uri, { dbName: `test_${randomUUID().slice(0, 8)}` });

  // Build every registered model's indexes so unique/partial indexes
  // behave exactly as they do in production.
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
});

afterEach(async () => {
  vi.restoreAllMocks();

  if (!process.env.TEST_VERBOSE) {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  }

  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
