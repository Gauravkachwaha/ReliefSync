import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import AuthToken from "../../src/models/AuthToken.js";
import User from "../../src/models/User.js";
import emailService from "../../src/services/emailService.js";
import { createNgoMember, createUser, DEFAULT_PASSWORD, authHeader } from "../support/factories.js";

const refreshCookieFrom = (res) => res.headers["set-cookie"]?.find((c) => c.startsWith("reliefsync_refresh="))?.split(";")[0];
const tokenFromLink = (link) => new URL(link).searchParams.get("token");
const flush = () => new Promise((resolve) => setTimeout(resolve, 60));

describe("account recovery and email verification", () => {
  let app;
  let user;
  let resetMail;
  let verifyMail;

  beforeEach(async () => {
    app = createApp();
    ({ user } = await createNgoMember("admin"));
    resetMail = vi.spyOn(emailService, "sendPasswordResetEmail").mockResolvedValue(true);
    verifyMail = vi.spyOn(emailService, "sendEmailVerificationEmail").mockResolvedValue(true);
  });
  afterEach(() => vi.restoreAllMocks());

  const forgot = (email) => request(app).post("/api/auth/forgot-password").send({ email });
  const requestResetToken = async () => {
    await forgot(user.email);
    await flush();
    return tokenFromLink(resetMail.mock.calls.at(-1)[1]);
  };
  const reset = (token, password = "Brand-new-pass1") => request(app).post("/api/auth/reset-password").send({ token, password });

  describe("forgot password", () => {
    it("gives the same answer for a registered and an unknown email", async () => {
      const known = await forgot(user.email);
      const unknown = await forgot("nobody@example.test");

      expect(known.status).toBe(200);
      expect(unknown.status).toBe(200);
      expect(unknown.body).toEqual(known.body);
    });

    it("emails a link only for a real, active account", async () => {
      await forgot("nobody@example.test");
      await flush();
      expect(resetMail).not.toHaveBeenCalled();

      await forgot(user.email);
      await flush();
      expect(resetMail).toHaveBeenCalledTimes(1);
      expect(resetMail.mock.calls[0][0]).toBe(user.email);
    });

    it("does not email a deactivated account", async () => {
      await User.updateOne({ _id: user._id }, { isActive: false });

      await forgot(user.email);
      await flush();

      expect(resetMail).not.toHaveBeenCalled();
    });

    it("stores only a hash of the token, never the token itself", async () => {
      const token = await requestResetToken();

      const stored = await AuthToken.findOne({ userId: user._id });

      expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(stored.tokenHash).not.toBe(token);
      expect(JSON.stringify(stored.toObject())).not.toContain(token);
      expect(stored.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it("quietly stops sending after the hourly limit without revealing it", async () => {
      process.env.PASSWORD_RESET_MAX_PER_HOUR = "2";
      const statuses = [];
      for (let i = 0; i < 4; i += 1) statuses.push((await forgot(user.email)).status);
      await flush();
      delete process.env.PASSWORD_RESET_MAX_PER_HOUR;

      expect(statuses).toEqual([200, 200, 200, 200]);
      expect(resetMail).toHaveBeenCalledTimes(2);
    });

    it("rejects a malformed email with 400", async () => {
      expect((await forgot("not-an-email")).status).toBe(400);
    });

    it("answers 503 DEPENDENCY_UNAVAILABLE when email cannot be delivered", async () => {
      vi.spyOn(emailService, "isDeliveryAvailable").mockReturnValue(false);

      const res = await forgot(user.email);

      expect(res.status).toBe(503);
      expect(res.body.code).toBe("DEPENDENCY_UNAVAILABLE");
    });
  });

  describe("reset password", () => {
    it("sets the new password so only it works for login", async () => {
      const token = await requestResetToken();

      const res = await reset(token);

      expect(res.status).toBe(200);
      const oldLogin = await request(app).post("/api/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
      const newLogin = await request(app).post("/api/auth/login").send({ email: user.email, password: "Brand-new-pass1" });
      expect(oldLogin.status).toBe(401);
      expect(newLogin.status).toBe(200);
    });

    it("works once: reusing the same link gives 400", async () => {
      const token = await requestResetToken();

      expect((await reset(token)).status).toBe(200);
      const again = await reset(token, "Another-pass-22");

      expect(again.status).toBe(400);
      expect((await request(app).post("/api/auth/login").send({ email: user.email, password: "Another-pass-22" })).status).toBe(401);
    });

    it("lets only one of two simultaneous uses win", async () => {
      const token = await requestResetToken();

      const results = await Promise.all([reset(token, "First-pass-111"), reset(token, "Second-pass-222")]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    });

    it("rejects an expired token", async () => {
      const token = await requestResetToken();
      await AuthToken.updateOne({ userId: user._id }, { expiresAt: new Date(Date.now() - 1000) });

      expect((await reset(token)).status).toBe(400);
    });

    it("rejects an unknown or malformed token and a short password", async () => {
      expect((await reset("a".repeat(64))).status).toBe(400);
      expect((await reset("short")).status).toBe(400);
      const token = await requestResetToken();
      expect((await reset(token, "short")).status).toBe(400);
    });

    it("does not accept an email-verification token as a reset token", async () => {
      await request(app).post("/api/auth/send-verification").set(authHeader(user));
      const verifyToken = tokenFromLink(verifyMail.mock.calls.at(-1)[1]);

      expect((await reset(verifyToken)).status).toBe(400);
    });

    it("signs the account out everywhere: an existing session can no longer refresh", async () => {
      const login = await request(app).post("/api/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
      const cookie = refreshCookieFrom(login);
      expect((await request(app).post("/api/auth/refresh").set("Cookie", cookie)).status).toBe(200);
      const freshLogin = await request(app).post("/api/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
      const otherDeviceCookie = refreshCookieFrom(freshLogin);

      await reset(await requestResetToken());

      expect((await request(app).post("/api/auth/refresh").set("Cookie", otherDeviceCookie)).status).toBe(401);
      expect((await User.findById(user._id).select("+refreshTokenHashes")).refreshTokenHashes).toEqual([]);
    });

    it("voids other outstanding reset links for the account", async () => {
      const first = await requestResetToken();
      const second = await requestResetToken();

      expect((await reset(second)).status).toBe(200);
      expect((await reset(first)).status).toBe(400);
    });
  });

  describe("email verification", () => {
    it("requires a login to request a verification email", async () => {
      expect((await request(app).post("/api/auth/send-verification")).status).toBe(401);
    });

    it("verifies the address once and records when", async () => {
      expect((await User.findById(user._id)).emailVerifiedAt).toBeNull();
      const sent = await request(app).post("/api/auth/send-verification").set(authHeader(user));
      expect(sent.status).toBe(200);
      const token = tokenFromLink(verifyMail.mock.calls.at(-1)[1]);

      const verified = await request(app).post("/api/auth/verify-email").send({ token });

      expect(verified.status).toBe(200);
      expect((await User.findById(user._id)).emailVerifiedAt).toBeInstanceOf(Date);
      expect((await request(app).post("/api/auth/verify-email").send({ token })).status).toBe(400);
    });

    it("does not send again once verified", async () => {
      await User.updateOne({ _id: user._id }, { emailVerifiedAt: new Date() });

      const res = await request(app).post("/api/auth/send-verification").set(authHeader(user));

      expect(res.body.data.alreadyVerified).toBe(true);
      expect(verifyMail).not.toHaveBeenCalled();
    });

    it("never blocks login for an unverified account", async () => {
      const res = await request(app).post("/api/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });

      expect(res.status).toBe(200);
      expect(res.body.data.user.emailVerifiedAt).toBeNull();
    });

    it("rejects an expired or unknown verification token", async () => {
      await request(app).post("/api/auth/send-verification").set(authHeader(user));
      const token = tokenFromLink(verifyMail.mock.calls.at(-1)[1]);
      await AuthToken.updateOne({ userId: user._id }, { expiresAt: new Date(Date.now() - 1000) });

      expect((await request(app).post("/api/auth/verify-email").send({ token })).status).toBe(400);
      expect((await request(app).post("/api/auth/verify-email").send({ token: "b".repeat(64) })).status).toBe(400);
    });

    it("works for a super admin too", async () => {
      const admin = await createUser({ role: "super_admin" });

      const res = await request(app).post("/api/auth/send-verification").set(authHeader(admin));

      expect(res.status).toBe(200);
    });
  });
});
