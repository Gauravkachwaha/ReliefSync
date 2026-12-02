import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Tests run in jsdom without the Tailwind plugin: class names are not styled,
// and assertions target roles, labels and text instead.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.js"],
    include: ["tests/**/*.test.{js,jsx}"],
    css: false,
  },
});
