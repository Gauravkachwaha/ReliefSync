import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import User from "../../src/models/User.js";
import { createNgoMember, DEFAULT_PASSWORD } from "../support/factories.js";

const refreshCookieFrom = (res) =>
  res.headers["set-cookie"]?.find((cookie) => cookie.startsWith("reliefsync_refresh="))?.split(";")[0];

describe("refresh token rotation", () => {
  let app;
  let user;

  const login = async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password: DEFAULT_PASSWORD });

    expect(res.status).toBe(200);
    return refreshCookieFrom(res);
  };

  beforeEach(async () => {
    app = createApp();
    ({ user } = await createNgoMember("admin"));
  });

  it("issues a new access token and rotates the refresh cookie", async () => {
    const firstCookie = await login();

    const res = await request(app).post("/api/auth/refresh").set("Cookie", firstCookie);

    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));

    const rotatedCookie = refreshCookieFrom(res);
    expect(rotatedCookie).toBeTruthy();
    expect(rotatedCookie).not.toBe(firstCookie);

    const stored = await User.findById(user._id).select("+refreshTokenHashes");
    expect(stored.refreshTokenHashes).toHaveLength(1);
  });

  it("rejects a refresh token that was already used (replay)", async () => {
    const firstCookie = await login();

    const first = await request(app).post("/api/auth/refresh").set("Cookie", firstCookie);
    expect(first.status).toBe(200);

    const replay = await request(app).post("/api/auth/refresh").set("Cookie", firstCookie);
    expect(replay.status).toBe(401);
    expect(replay.body.success).toBe(false);
  });

  it("revokes every session when a used refresh token is replayed", async () => {
    const firstCookie = await login();
    const otherCookie = await login();

    const rotated = await request(app).post("/api/auth/refresh").set("Cookie", firstCookie);
    expect(rotated.status).toBe(200);
    const rotatedCookie = refreshCookieFrom(rotated);

    const replay = await request(app).post("/api/auth/refresh").set("Cookie", firstCookie);
    expect(replay.status).toBe(401);

    // The other device's session and the freshly rotated one both stop working.
    const other = await request(app).post("/api/auth/refresh").set("Cookie", otherCookie);
    expect(other.status).toBe(401);

    const rotatedAgain = await request(app).post("/api/auth/refresh").set("Cookie", rotatedCookie);
    expect(rotatedAgain.status).toBe(401);

    const stored = await User.findById(user._id).select("+refreshTokenHashes");
    expect(stored.refreshTokenHashes).toEqual([]);
  });

  it("rejects a missing refresh cookie", async () => {
    const res = await request(app).post("/api/auth/refresh");

    expect(res.status).toBe(401);
  });

  it("revokes the session on logout", async () => {
    const cookie = await login();

    const logout = await request(app).post("/api/auth/logout").set("Cookie", cookie);
    expect(logout.status).toBe(200);

    const res = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(res.status).toBe(401);
  });

  it("treats logout without a cookie as a no-op success", async () => {
    const res = await request(app).post("/api/auth/logout");

    expect(res.status).toBe(200);
  });

  it("stops refreshing once the account is deactivated", async () => {
    const cookie = await login();
    await User.updateOne({ _id: user._id }, { isActive: false });

    const res = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(res.status).toBe(401);
  });
});
