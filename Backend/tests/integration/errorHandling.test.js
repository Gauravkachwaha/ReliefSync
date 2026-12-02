import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import mongoose from "mongoose";

import errorMiddleware from "../../src/middlewares/errorMiddleware.js";
import { AppError } from "../../src/utils/AppError.js";

const castError = async () => {
  try {
    await mongoose.model("User").findById("not-an-object-id");
  } catch (error) {
    return error;
  }
  throw new Error("expected a CastError");
};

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
    expect(res.body).toEqual({ success: false, message: "Internal Server Error", code: "INTERNAL_ERROR" });
  });

  it("hides the message of explicit 5xx errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("AI key sk-secret rejected"), { status: 503 });
    const res = await request(appThrowing(error)).get("/boom");

    expect(res.status).toBe(503);
    expect(res.body.message).toBe("Internal Server Error");
    expect(res.body.code).toBe("DEPENDENCY_UNAVAILABLE");
  });

  it("keeps 4xx messages for the client", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("Need not found"), { status: 404 });
    const res = await request(appThrowing(error)).get("/boom");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Need not found");
    expect(res.body.code).toBe("NOT_FOUND");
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

  it("maps AppError with field errors", async () => {
    const error = new AppError(400, "Validation failed", {
      errors: [{ path: "email", message: "Invalid email" }],
    });
    const res = await request(appThrowing(error)).get("/boom");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      message: "Validation failed",
      code: "VALIDATION_ERROR",
      errors: [{ path: "email", message: "Invalid email" }],
    });
  });

  it("maps mongoose CastError to 400 INVALID_ID", async () => {
    const res = await request(appThrowing(await castError())).get("/boom");

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_ID");
  });

  it("maps mongoose ValidationError to 400 with field errors", async () => {
    const err = new mongoose.Error.ValidationError();
    err.addError("name", new mongoose.Error.ValidatorError({ path: "name", message: "Name is required" }));
    const res = await request(appThrowing(err)).get("/boom");

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(res.body.errors).toEqual([{ path: "name", message: "Name is required" }]);
  });

  it("maps duplicate key errors to 409 CONFLICT", async () => {
    const err = Object.assign(new Error("E11000 duplicate key"), { code: 11000, keyPattern: { email: 1 } });
    const res = await request(appThrowing(err)).get("/boom");

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ success: false, message: "A record with this email already exists", code: "CONFLICT" });
  });

  it("maps upload and body-size errors to 413", async () => {
    const upload = Object.assign(new Error("File too large"), { name: "MulterError", code: "LIMIT_FILE_SIZE" });
    const body = Object.assign(new Error("too big"), { type: "entity.too.large" });

    for (const err of [upload, body]) {
      const res = await request(appThrowing(err)).get("/boom");
      expect(res.status).toBe(413);
      expect(res.body.code).toBe("PAYLOAD_TOO_LARGE");
    }
  });
});
