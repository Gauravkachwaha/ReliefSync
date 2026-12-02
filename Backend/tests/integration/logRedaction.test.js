import { Writable } from "node:stream";

import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createLogger, createRequestLogger, redactUrl } from "../../src/utils/logger.js";

const SECRETS = {
  bearer: "eyJ.secret-access-token.sig",
  cookie: "reliefsync_refresh=secret-refresh-cookie",
  tracking: "secret-tracking-header-value",
  query: "secret-query-token-value",
  password: "S3cret-P@ssw0rd",
  email: "private.person@example.org",
  phone: "+911234567890",
  refresh: "secret-refresh-value",
};

describe("log redaction", () => {
  const capture = () => {
    let output = "";
    const stream = new Writable({
      write(chunk, encoding, callback) {
        output += chunk.toString();
        callback();
      },
    });
    const logger = createLogger({ stream, level: "debug" });
    const app = express();
    app.use(createRequestLogger(logger));
    app.use(express.json());
    app.all("/api/echo", (req, res) => {
      // Developers sometimes log payloads; redaction must still protect them.
      req.log.info({ body: req.body, user: { email: SECRETS.email, phone: SECRETS.phone } }, "payload");
      res.cookie("session", "secret-set-cookie").json({ ok: true });
    });
    return { app, read: () => output };
  };

  it("never writes tokens, cookies, passwords or contact details to the log", async () => {
    const { app, read } = capture();

    await request(app)
      .post(`/api/echo?token=${SECRETS.query}`)
      .set("Authorization", `Bearer ${SECRETS.bearer}`)
      .set("Cookie", SECRETS.cookie)
      .set("X-Tracking-Token", SECRETS.tracking)
      .send({ password: SECRETS.password, refreshToken: SECRETS.refresh, token: SECRETS.tracking });

    const logs = read();
    expect(logs).toContain("payload");

    for (const [name, secret] of Object.entries(SECRETS)) {
      expect(logs, `${name} leaked into the log`).not.toContain(secret);
    }
    expect(logs).not.toContain("secret-set-cookie");
    expect(logs).toContain("[Redacted]");
  });

  it("scrubs sensitive query parameters from URLs but keeps the rest", () => {
    expect(redactUrl("/api/public/complaints/RS-1?token=abc123&page=2")).toBe(
      "/api/public/complaints/RS-1?token=[Redacted]&page=2",
    );
    expect(redactUrl("/a?x=1&password=hunter2")).toBe("/a?x=1&password=[Redacted]");
    expect(redactUrl("/plain")).toBe("/plain");
  });
});
