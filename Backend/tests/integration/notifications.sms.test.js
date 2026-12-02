import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/queues/reliefBackgroundQueue.js", () => ({
  enqueueNotificationDelivery: vi.fn(async ({ jobId }) => ({ id: jobId })),
}));

import { createApp } from "../../src/app.js";
import NotificationLog from "../../src/models/NotificationLog.js";
import Volunteer from "../../src/models/Volunteer.js";
import notificationService from "../../src/services/notificationService.js";
import smsChannel from "../../src/services/notificationChannels/smsChannel.js";
import { authHeader, createNgo, createVolunteer, createVolunteerWithAccount } from "../support/factories.js";

const ENV = ["NOTIFICATION_SMS_ENABLED", "NOTIFICATION_SMS_DAILY_CAP", "NOTIFICATION_SMS_WEBHOOK_SECRET", "NOTIFICATION_SMS_PROVIDER"];

describe("SMS notifications", () => {
  let ngo;
  let providerSend;

  const consenting = (overrides = {}) =>
    createVolunteer({ ngo, phone: "+919876543210", smsConsentAt: new Date(), notificationPreferences: { sms: true }, ...overrides });

  const smsFor = (volunteer, key = `k-${Math.random()}`) =>
    notificationService.createAndQueueNotification({
      idempotencyKey: key,
      type: "VOLUNTEER_CASE_OFFER_CREATED",
      recipientType: "VOLUNTEER",
      volunteerId: volunteer._id,
      channel: "SMS",
      subject: "ReliefSync: new case RS-1",
      message: "New case near you",
    });

  beforeEach(async () => {
    process.env.NOTIFICATION_SMS_ENABLED = "true";
    ngo = await createNgo();
    providerSend = vi.spyOn(smsChannel.providers.mock, "send");
  });
  afterEach(() => {
    ENV.forEach((key) => delete process.env[key]);
    vi.restoreAllMocks();
  });

  it("sends to a consenting volunteer and records the provider message id", async () => {
    const notification = await smsFor(await consenting());

    const result = await notificationService.deliverNotification(notification._id);

    expect(result.delivered).toBe(true);
    const stored = await NotificationLog.findById(notification._id);
    expect(stored.status).toBe("SENT");
    expect(stored.providerMessageId).toMatch(/^mock-/);
    expect(stored.deliveryStatus).toBe("ACCEPTED");
    expect(providerSend).toHaveBeenCalledWith(expect.objectContaining({ to: "+919876543210" }));
  });

  it.each([
    ["no consent", { smsConsentAt: null, notificationPreferences: { sms: false } }, "NO_SMS_CONSENT"],
    ["consent withdrawn but timestamp left", { notificationPreferences: { sms: false } }, "NO_SMS_CONSENT"],
    ["no phone", { phone: null }, "NO_PHONE_NUMBER"],
  ])("never sends with %s, and does not retry", async (_label, overrides, reason) => {
    const notification = await smsFor(await consenting(overrides));

    const result = await notificationService.deliverNotification(notification._id);

    expect(result).toMatchObject({ delivered: false, reason });
    expect(providerSend).not.toHaveBeenCalled();
    const stored = await NotificationLog.findById(notification._id);
    expect(stored.status).toBe("CANCELLED");
    expect(stored.skipReason).toBe(reason);
  });

  it("does nothing while the SMS channel is disabled", async () => {
    process.env.NOTIFICATION_SMS_ENABLED = "false";
    const notification = await smsFor(await consenting());

    const result = await notificationService.deliverNotification(notification._id);

    expect(result.reason).toBe("SMS_DISABLED");
    expect(providerSend).not.toHaveBeenCalled();
  });

  it("stops at the daily cap", async () => {
    process.env.NOTIFICATION_SMS_DAILY_CAP = "2";
    const volunteer = await consenting();
    const results = [];
    for (let i = 0; i < 3; i += 1) {
      const n = await smsFor(volunteer);
      results.push(await notificationService.deliverNotification(n._id));
    }

    expect(results.map((r) => r.delivered)).toEqual([true, true, false]);
    expect(results[2].reason).toBe("SMS_DAILY_CAP_REACHED");
    expect(providerSend).toHaveBeenCalledTimes(2);
  });

  it("marks a provider failure FAILED and retries it (outbox behaviour unchanged)", async () => {
    providerSend.mockRejectedValueOnce(new Error("vendor timeout"));
    const notification = await smsFor(await consenting());

    await expect(notificationService.deliverNotification(notification._id)).rejects.toThrow("vendor timeout");
    expect((await NotificationLog.findById(notification._id)).status).toBe("FAILED");

    const retried = await notificationService.deliverNotification(notification._id);
    expect(retried.delivered).toBe(true);
    expect((await NotificationLog.findById(notification._id)).deliveryAttempts).toBe(2);
  });

  it("deduplicates per channel: the same SMS event twice is one row, and email and SMS do not collide", async () => {
    const volunteer = await consenting();
    await smsFor(volunteer, "offer-1:sms");
    await smsFor(volunteer, "offer-1:sms");
    await notificationService.createAndQueueNotification({ idempotencyKey: "offer-1", type: "VOLUNTEER_CASE_OFFER_CREATED", recipientType: "VOLUNTEER", volunteerId: volunteer._id, channel: "CONSOLE", subject: "s", message: "m" });

    expect(await NotificationLog.countDocuments({ channel: "SMS" })).toBe(1);
    expect(await NotificationLog.countDocuments({ volunteerId: volunteer._id })).toBe(2);
  });

  it("a sent SMS is not delivered again by a second worker", async () => {
    const notification = await smsFor(await consenting());

    const results = await Promise.all([notificationService.deliverNotification(notification._id), notificationService.deliverNotification(notification._id)]);

    expect(results.filter((r) => r.delivered)).toHaveLength(1);
    expect(providerSend).toHaveBeenCalledTimes(1);
  });

  describe("consent preferences", () => {
    it("lets a volunteer turn SMS on (recording consent) and off (withdrawing it)", async () => {
      const app = createApp();
      const { user, volunteer } = await createVolunteerWithAccount(ngo, { phone: "+911112223334" });

      const on = await request(app).patch("/api/volunteers/me/notification-preferences").set(authHeader(user)).send({ sms: true });
      expect(on.status).toBe(200);
      const afterOn = await Volunteer.findById(volunteer._id);
      expect(afterOn.notificationPreferences.sms).toBe(true);
      expect(afterOn.smsConsentAt).toBeInstanceOf(Date);

      await request(app).patch("/api/volunteers/me/notification-preferences").set(authHeader(user)).send({ sms: false });
      const afterOff = await Volunteer.findById(volunteer._id);
      expect(afterOff.notificationPreferences.sms).toBe(false);
      expect(afterOff.smsConsentAt).toBeNull();
    });

    it("validates the body and is volunteer-only", async () => {
      const app = createApp();
      const { user } = await createVolunteerWithAccount(ngo);
      const { createUser } = await import("../support/factories.js");
      const admin = await createUser({ role: "admin", ngo });

      expect((await request(app).patch("/api/volunteers/me/notification-preferences").set(authHeader(user)).send({ sms: "yes" })).status).toBe(400);
      expect((await request(app).patch("/api/volunteers/me/notification-preferences").set(authHeader(admin)).send({ sms: true })).status).toBe(403);
      expect((await request(app).patch("/api/volunteers/me/notification-preferences").send({ sms: true })).status).toBe(401);
    });
  });

  describe("delivery status webhook", () => {
    const post = (body, secret) => {
      const req = request(createApp()).post("/api/notifications/sms-status").send(body);
      return secret === undefined ? req : req.set("X-Webhook-Secret", secret);
    };

    it("is off (404) until a secret is configured", async () => {
      expect((await post({ providerMessageId: "x", status: "delivered" }, "anything")).status).toBe(404);
    });

    it("rejects a wrong or missing secret", async () => {
      process.env.NOTIFICATION_SMS_WEBHOOK_SECRET = "s3cret-value";
      expect((await post({ providerMessageId: "x", status: "delivered" }, "nope")).status).toBe(401);
      expect((await post({ providerMessageId: "x", status: "delivered" })).status).toBe(401);
    });

    it("records delivery once and ignores late or repeated callbacks", async () => {
      process.env.NOTIFICATION_SMS_WEBHOOK_SECRET = "s3cret-value";
      const notification = await smsFor(await consenting());
      await notificationService.deliverNotification(notification._id);
      const { providerMessageId } = await NotificationLog.findById(notification._id);

      const first = await post({ providerMessageId, status: "delivered" }, "s3cret-value");
      const late = await post({ providerMessageId, status: "failed" }, "s3cret-value");

      expect(first.body.data.updated).toBe(true);
      expect(late.body.data.updated).toBe(false);
      const stored = await NotificationLog.findById(notification._id);
      expect(stored.deliveryStatus).toBe("DELIVERED");
      expect(stored.deliveredAt).toBeInstanceOf(Date);
    });

    it("validates the payload", async () => {
      process.env.NOTIFICATION_SMS_WEBHOOK_SECRET = "s3cret-value";
      expect((await post({ providerMessageId: "x", status: "read" }, "s3cret-value")).status).toBe(400);
      expect((await post({ status: "delivered" }, "s3cret-value")).status).toBe(400);
    });
  });
});
