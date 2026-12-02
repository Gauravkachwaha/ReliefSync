import { beforeEach, describe, expect, it, vi } from "vitest";

import NotificationLog from "../../src/models/NotificationLog.js";
import notificationService from "../../src/services/notificationService.js";

// The BullMQ producer is replaced so no Redis is needed; each test decides
// whether enqueueing succeeds or throws like a Redis outage.
vi.mock("../../src/queues/reliefBackgroundQueue.js", () => ({
  enqueueNotificationDelivery: vi.fn(),
}));

const { enqueueNotificationDelivery } = await import("../../src/queues/reliefBackgroundQueue.js");

const base = (overrides = {}) => ({
  type: "NGO_CASE_OFFER",
  recipientType: "NGO",
  subject: "New case offer",
  message: "A new case needs your attention",
  channel: "CONSOLE",
  ...overrides,
});

describe("notification outbox", () => {
  beforeEach(() => {
    enqueueNotificationDelivery.mockReset();
    enqueueNotificationDelivery.mockImplementation(async ({ jobId }) => ({ id: jobId }));
  });

  describe("idempotency", () => {
    it("creates one record and one job for a repeated event", async () => {
      const key = "ngo-offer-1";

      const first = await notificationService.createAndQueueNotification(base({ idempotencyKey: key }));
      const second = await notificationService.createAndQueueNotification(base({ idempotencyKey: key }));

      expect(String(second._id)).toBe(String(first._id));
      expect(await NotificationLog.countDocuments()).toBe(1);
      expect(enqueueNotificationDelivery).toHaveBeenCalledTimes(1);
    });

    it("creates one record when the same event is raised concurrently", async () => {
      const results = await Promise.all(
        Array.from({ length: 6 }, () =>
          notificationService.createAndQueueNotification(base({ idempotencyKey: "race-key" })),
        ),
      );

      expect(new Set(results.map((notification) => String(notification._id))).size).toBe(1);
      expect(await NotificationLog.countDocuments()).toBe(1);
    });

    it("treats different keys as different notifications", async () => {
      await notificationService.createAndQueueNotification(base({ idempotencyKey: "a" }));
      await notificationService.createAndQueueNotification(base({ idempotencyKey: "b" }));

      expect(await NotificationLog.countDocuments()).toBe(2);
    });

    it("records a job id so the notification is not queued again", async () => {
      const notification = await notificationService.createAndQueueNotification(
        base({ idempotencyKey: "job-id" }),
      );

      expect(notification.bullMqJobId).toBe(`notification_${notification._id}`);
    });
  });

  describe("when the queue is unavailable", () => {
    beforeEach(() => {
      enqueueNotificationDelivery.mockRejectedValue(new Error("Redis down"));
    });

    it("keeps the notification QUEUED with the error instead of failing the caller", async () => {
      const notification = await notificationService.createAndQueueNotification(
        base({ idempotencyKey: "outage" }),
      );

      expect(notification.status).toBe("QUEUED");
      expect(notification.bullMqJobId).toBeNull();
      expect(notification.lastError).toBe("Redis down");
    });

    it("queues it on the next attempt for the same event", async () => {
      await notificationService.createAndQueueNotification(base({ idempotencyKey: "retry" }));

      enqueueNotificationDelivery.mockImplementation(async ({ jobId }) => ({ id: jobId }));
      const again = await notificationService.createAndQueueNotification(base({ idempotencyKey: "retry" }));

      expect(again.bullMqJobId).toBeTruthy();
      expect(await NotificationLog.countDocuments()).toBe(1);
    });
  });

  describe("requeue sweep", () => {
    const createStuck = async (overrides = {}) =>
      NotificationLog.create({
        ...base(),
        status: "QUEUED",
        bullMqJobId: null,
        ...overrides,
      });

    const backdate = (notification, ms) =>
      NotificationLog.collection.updateOne(
        { _id: notification._id },
        { $set: { createdAt: new Date(Date.now() - ms) } },
      );

    beforeEach(() => {
      process.env.NOTIFICATION_REQUEUE_GRACE_MS = "60000";
    });

    it("requeues notifications that never got a job once past the grace period", async () => {
      const stuck = await createStuck();
      await backdate(stuck, 5 * 60 * 1000);

      const result = await notificationService.requeueStuckNotifications();

      expect(result).toMatchObject({ checkedCount: 1, requeuedCount: 1, skippedCount: 0 });
      expect((await NotificationLog.findById(stuck._id)).bullMqJobId).toBe(`notification_${stuck._id}`);
    });

    it("leaves recent, in-flight and delivered notifications alone", async () => {
      await createStuck();
      const inFlight = await createStuck({ bullMqJobId: "job-1" });
      const sent = await createStuck({ status: "SENT" });
      await Promise.all([backdate(inFlight, 600000), backdate(sent, 600000)]);

      const result = await notificationService.requeueStuckNotifications();

      expect(result.checkedCount).toBe(0);
      expect(enqueueNotificationDelivery).not.toHaveBeenCalled();
    });

    it("is idempotent: a second sweep finds nothing to do", async () => {
      const stuck = await createStuck();
      await backdate(stuck, 5 * 60 * 1000);

      await notificationService.requeueStuckNotifications();
      const second = await notificationService.requeueStuckNotifications();

      expect(second.checkedCount).toBe(0);
      expect(enqueueNotificationDelivery).toHaveBeenCalledTimes(1);
    });

    it("counts failures as skipped and retries them on the next sweep", async () => {
      const stuck = await createStuck();
      await backdate(stuck, 5 * 60 * 1000);
      enqueueNotificationDelivery.mockRejectedValueOnce(new Error("still down"));

      const first = await notificationService.requeueStuckNotifications();
      expect(first).toMatchObject({ requeuedCount: 0, skippedCount: 1 });

      const second = await notificationService.requeueStuckNotifications();
      expect(second.requeuedCount).toBe(1);
    });
  });

  describe("delivery", () => {
    const create = (overrides = {}) =>
      NotificationLog.create({ ...base(), status: "QUEUED", ...overrides });

    it("delivers a notification exactly once even if two workers race", async () => {
      const notification = await create();

      const results = await Promise.all([
        notificationService.deliverNotification(notification._id),
        notificationService.deliverNotification(notification._id),
      ]);

      expect(results.filter((result) => result.delivered)).toHaveLength(1);

      const stored = await NotificationLog.findById(notification._id);
      expect(stored.status).toBe("SENT");
      expect(stored.deliveryAttempts).toBe(1);
    });

    it("does not redeliver a sent notification", async () => {
      const notification = await create({ status: "SENT" });

      const result = await notificationService.deliverNotification(notification._id);

      expect(result).toMatchObject({ delivered: false });
    });

    it("marks a failed delivery FAILED and allows a retry", async () => {
      // WHATSAPP has no provider yet, so delivery fails like any provider error would.
      const notification = await create({ channel: "WHATSAPP" });

      await expect(notificationService.deliverNotification(notification._id)).rejects.toThrow(
        /not implemented/,
      );

      const failed = await NotificationLog.findById(notification._id);
      expect(failed.status).toBe("FAILED");
      expect(failed.lastError).toMatch(/not implemented/);

      await NotificationLog.updateOne({ _id: notification._id }, { channel: "CONSOLE" });
      const retried = await notificationService.deliverNotification(notification._id);

      expect(retried.delivered).toBe(true);
      expect((await NotificationLog.findById(notification._id)).deliveryAttempts).toBe(2);
    });
  });
});
