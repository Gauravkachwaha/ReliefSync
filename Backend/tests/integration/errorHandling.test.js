import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import errorMiddleware from "../../src/middlewares/errorMiddleware.js";

const appThrowing = (error) => {
  const app = express();
  app.get("/boom", (req, res, next) => next(error));
  app.use(errorMiddleware);
  return app;
};

describe("errorMiddleware", () => {
  it("hides the message of unexpected errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(appThrowing(new Error("connect ECONNREFUSED mongodb://user:pw@host"))).get("/boom");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: "Internal Server Error" });
  });

  it("hides the message of explicit 5xx errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("AI key sk-secret rejected"), { status: 503 });
    const res = await request(appThrowing(error)).get("/boom");

    expect(res.status).toBe(503);
    expect(res.body.message).toBe("Internal Server Error");
  });

  it("keeps 4xx messages for the client", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("Need not found"), { status: 404 });
    const res = await request(appThrowing(error)).get("/boom");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Need not found");
  });

  it("answers malformed JSON with a 400 envelope", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(createApp())
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{bad json");

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
