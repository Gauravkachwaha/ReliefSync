import http from "node:http";

import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { getRequestId, runWithRequestId } from "../../src/utils/requestContext.js";

describe("request id context", () => {
  it("is available to async code during a request and absent outside one", async () => {
    expect(getRequestId()).toBeUndefined();

    const seen = await runWithRequestId("req-1", async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return getRequestId();
    });
    expect(seen).toBe("req-1");
  });

  it("echoes an incoming id on responses", async () => {
    const res = await request(createApp()).get("/api/health").set("X-Request-Id", "trace-77");

    expect(res.headers["x-request-id"]).toBe("trace-77");
  });

  it("forwards the id to the AI service as X-Request-Id", async () => {
    let received;
    const server = http.createServer((req, res) => {
      received = req.headers["x-request-id"];
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ success: true }));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

    // aiService reads its URL when first imported, so import a fresh copy.
    process.env.AI_SERVICE_URL = `http://127.0.0.1:${server.address().port}`;
    vi.resetModules();
    const { default: aiService } = await import("../../src/services/aiService.js");
    const context = await import("../../src/utils/requestContext.js");

    try {
      await context.runWithRequestId("trace-ai-1", () => aiService.pingFastApiService());
    } finally {
      server.close();
    }

    expect(received).toBe("trace-ai-1");
  });
});
