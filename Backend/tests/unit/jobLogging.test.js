import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { withJobLogging } from "../../src/utils/jobLogging.js";
import { createLogger } from "../../src/utils/logger.js";

const capture = () => {
  const lines = [];
  const stream = new Writable({
    write(chunk, encoding, callback) {
      lines.push(...chunk.toString().split("\n").filter(Boolean).map((line) => JSON.parse(line)));
      callback();
    },
  });
  return { lines, log: createLogger({ stream, level: "info" }) };
};

describe("withJobLogging", () => {
  it("logs start and finish with job id, name, attempt and duration, and returns the result", async () => {
    const { lines, log } = capture();
    const run = withJobLogging("background", async () => "done", log);

    await expect(run({ id: "42", name: "ngo.expiry", attemptsMade: 1 })).resolves.toBe("done");

    expect(lines.map((l) => l.msg)).toEqual(["job started", "job finished"]);
    expect(lines[1]).toMatchObject({ queue: "background", jobId: "42", jobName: "ngo.expiry", attempt: 2 });
    expect(lines[1].durationMs).toBeGreaterThanOrEqual(0);
  });

  it("logs failures with the same fields and rethrows so BullMQ retries", async () => {
    const { lines, log } = capture();
    const run = withJobLogging("escalation", async () => { throw new Error("boom"); }, log);

    await expect(run({ id: "7", name: "sweep" })).rejects.toThrow("boom");

    const failure = lines.find((l) => l.msg === "job failed");
    expect(failure).toMatchObject({ level: 50, jobId: "7", attempt: 1, queue: "escalation" });
  });
});
