import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { createNgoMember, createUser, DEFAULT_PASSWORD } from "../support/factories.js";

describe("POST /api/auth/login", () => {
  let app;

  beforeEach(() => {
    app = createApp();
  });

  it("returns an access token, the user and an HttpOnly refresh cookie", async () => {
    const { user } = await createNgoMember("admin");

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password: DEFAULT_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user.email).toBe(user.email);
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.refreshToken).toBeUndefined();

    const cookie = res.headers["set-cookie"].join(";");
    expect(cookie).toMatch(/reliefsync_refresh=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/auth/);
  });

  it("matches emails case-insensitively", async () => {
    const { user } = await createNgoMember("coordinator");

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email.toUpperCase(), password: DEFAULT_PASSWORD });

    expect(res.status).toBe(200);
  });

  it("rejects a wrong password with a generic message", async () => {
    const { user } = await createNgoMember("admin");

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password: "not-the-password" });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, message: "Invalid credentials" });
  });

  it("rejects unknown emails with the same message as wrong passwords", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.test", password: DEFAULT_PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Invalid credentials");
  });

  it("rejects inactive accounts", async () => {
    const { ngo } = await createNgoMember("admin");
    const inactive = await createUser({ role: "coordinator", ngo, isActive: false });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: inactive.email, password: DEFAULT_PASSWORD });

    expect(res.status).toBe(401);
  });

  it("requires email and password", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "a@example.test" });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
