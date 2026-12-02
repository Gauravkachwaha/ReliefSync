import { Writable } from "node:stream";

import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import errorMiddleware from "../../src/middlewares/errorMiddleware.js";
import { createLogger, createRequestLogger } from "../../src/utils/logger.js";

const buildApp = () => {
  const lines = [];
  const stream = new Writable({
    write(chunk, encoding, callback) {
      lines.push(...chunk.toString().split("\n").filter(Boolean).map((line) => JSON.parse(line)));
      callback();
    },
  });
  const logger = createLogger({ stream, level: "info" });

  const app = express();
  app.use(createRequestLogger(logger));
  app.use(express.json());
  app.get("/api/ok", (req, res) => {
    req.log.info({ user: { email: "person@example.org", password: "hunter2" }, token: "secret-token" }, "handler log");
    res.json({ id: req.id });
  });
  app.get("/api/health", (req, res) => res.json({ ok: true }));
  app.get("/api/boom", (req, res, next) => next(new Error("db exploded")));
  app.use(errorMiddleware);

  return { app, lines };
};

describe("request logging", () => {
  it("generates a request id, returns it and logs it", async () => {
    const { app, lines } = buildApp();

    const res = await request(app).get("/api/ok");

    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.id).toBe(res.headers["x-request-id"]);
    expect(lines.some((line) => line.req?.id === res.headers["x-request-id"] && line.res?.statusCode === 200)).toBe(true);
  });

  it("reuses a safe incoming id and replaces an unsafe one", async () => {
    const { app } = buildApp();

    const kept = await request(app).get("/api/ok").set("X-Request-Id", "trace-abc.123");
    expect(kept.headers["x-request-id"]).toBe("trace-abc.123");

    const replaced = await request(app).get("/api/ok").set("X-Request-Id", 'bad id"{injected}<>');
    expect(replaced.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);

    const tooLong = await request(app).get("/api/ok").set("X-Request-Id", "a".repeat(65));
    expect(tooLong.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("does not log health probes and logs 5xx errors at error level with the request id", async () => {
    const { app, lines } = buildApp();

    await request(app).get("/api/health");
    expect(lines).toHaveLength(0);

    const res = await request(app).get("/api/boom");
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Internal Server Error");
    const failure = lines.find((line) => line.msg === "request failed");
    expect(failure.level).toBe(50);
    expect(failure.requestId).toBe(res.headers["x-request-id"]);
    expect(JSON.stringify(failure)).toContain("db exploded");
  });
});
