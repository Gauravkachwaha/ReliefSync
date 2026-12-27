import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upsertJobScheduler = vi.fn(async () => {});

vi.mock("../../src/queues/reliefBackgroundQueue.js", () => ({
  getReliefBackgroundQueue: () => ({ upsertJobScheduler }),
}));

const { ensureRecurringBackgroundJobs } = await import("../../src/schedulers/recurringBackgroundJobs.js");

const ENV_KEYS = ["AGENTS_ENABLED", "AGENT_SITREP_ENABLED", "SITREP_CRON"];
let savedEnv;

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  upsertJobScheduler.mockClear();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
});

describe("daily situation report schedule", () => {
  it("is registered in UTC at the configured time when the flag is on", async () => {
    process.env.AGENTS_ENABLED = "true";
    process.env.AGENT_SITREP_ENABLED = "true";
    process.env.SITREP_CRON = "30 1 * * *";

    await ensureRecurringBackgroundJobs();

    expect(upsertJobScheduler).toHaveBeenCalledWith(
      "situation-report-daily-v1",
      { pattern: "30 1 * * *", tz: "UTC" },
      expect.objectContaining({ name: "sitrep.daily" }),
    );
  });

  it("is not registered while the flag is off", async () => {
    process.env.AGENTS_ENABLED = "true";
    process.env.AGENT_SITREP_ENABLED = "false";

    await ensureRecurringBackgroundJobs();

    const ids = upsertJobScheduler.mock.calls.map((call) => call[0]);
    expect(ids).not.toContain("situation-report-daily-v1");
  });
});
