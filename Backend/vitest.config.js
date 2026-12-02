import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    globalSetup: ["./tests/setup/globalSetup.js"],
    setupFiles: ["./tests/setup/testEnv.js"],
    // One in-memory mongod is shared; each test file uses its own database.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 120000,
  },
});
