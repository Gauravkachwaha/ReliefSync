import notificationRepository from "../repositories/notificationRepository.js";
import { getChannel, NotificationSkipped } from "./notificationChannels/index.js";

import { enqueueNotificationDelivery } from "../queues/reliefBackgroundQueue.js";
import { getNotificationRequeueConfig } from "../config/notificationRequeueConfig.js";
import { logger } from "../utils/logger.js";

class NotificationService {
  getDefaultChannel() {
    return (process.env.NOTIFICATION_DEFAULT_CHANNEL || "CONSOLE")
      .trim()
      .toUpperCase();
  }

  isConsoleEnabled() {
    return (
      String(process.env.NOTIFICATION_CONSOLE_ENABLED || "true")
        .trim()
        .toLowerCase() === "true"
    );
  }

  normalizeChannel(channel) {
    const selectedChannel = String(channel || this.getDefaultChannel())
      .trim()
      .toUpperCase();

    const allowedChannels = ["CONSOLE", "IN_APP", "EMAIL", "SMS", "WHATSAPP"];

    return allowedChannels.includes(selectedChannel)
      ? selectedChannel
      : "CONSOLE";
  }

  buildDeliveryJobId(notificationId) {
    return `notification_${String(notificationId)}`;
  }

  async createAndQueueNotification({
    idempotencyKey = null,
    type,
    recipientType,
    recipientUserId = null,
    ngoId = null,
    volunteerId = null,
    complaintId = null,
    ngoCaseOfferId = null,
    volunteerOfferId = null,
    channel = null,
    subject,
    message,
    payload = {},
  }) {
    const { notification, created } =
      await notificationRepository.createIfAbsent({
        idempotencyKey,
        type,
        recipientType,
        recipientUserId,
        ngoId,
        volunteerId,
        complaintId,
        ngoCaseOfferId,
        volunteerOfferId,
        channel: this.normalizeChannel(channel),
        subject,
        message,
        payload,
        status: "QUEUED",
      });

    const shouldQueue =
      created ||
      (notification.status === "QUEUED" && !notification.bullMqJobId);

    if (!shouldQueue) {
      return notification;
    }

    try {
      const job = await enqueueNotificationDelivery({
        notificationId: notification._id,
        notificationType: notification.type,
        jobId: this.buildDeliveryJobId(notification._id),
      });

      return await notificationRepository.saveBullMqJobId(
        notification._id,
        job.id,
      );
    } catch (error) {
      logger.warn(`⚠️ Notification created but could not be queued: ${error.message}`);

      return await notificationRepository.markQueueError(
        notification._id,
        error.message,
      );
    }
  }

  async deliverNotification(notificationId) {
    const notification =
      await notificationRepository.claimForProcessing(notificationId);

    if (!notification) {
      return {
        delivered: false,
        reason: "NOTIFICATION_NOT_FOUND_OR_NOT_DELIVERABLE",
      };
    }

    try {
      const channel = getChannel(notification.channel);
      if (!channel) {
        throw new Error(`Channel ${notification.channel} is not implemented yet`);
      }

      const result = (await channel.send(notification)) || {};

      await notificationRepository.markSent(notification._id, result);

      return {
        delivered: true,
        notificationId: notification._id,
        channel: notification.channel,
        type: notification.type,
      };
    } catch (error) {
      if (error instanceof NotificationSkipped) {
        await notificationRepository.markSkipped(notification._id, error.reason);
        return { delivered: false, notificationId: notification._id, reason: error.reason };
      }

      await notificationRepository.markFailed(notification._id, error.message);

      throw error;
    }
  }

  // Kept for callers and tests that address a channel directly.
  async deliverConsoleNotification(notification) {
    return getChannel("CONSOLE").send(notification);
  }

  async deliverInAppNotification(notification) {
    return getChannel("IN_APP").send(notification);
  }

  // Recurring sweep for notifications whose original enqueue attempt threw
  // (e.g. a brief Redis outage): they were persisted with status "QUEUED"
  // but never got a bullMqJobId, so nothing would otherwise ever retry
  // queuing them.
  async requeueStuckNotifications() {
    const { graceMs, batchSize } = getNotificationRequeueConfig();

    const cutoffDate = new Date(Date.now() - graceMs);

    const stuckNotifications = await notificationRepository.findStuckQueued(
      cutoffDate,
      batchSize,
    );

    let requeuedCount = 0;
    let skippedCount = 0;

    for (const notification of stuckNotifications) {
      try {
        const job = await enqueueNotificationDelivery({
          notificationId: notification._id,
          notificationType: notification.type,
          jobId: this.buildDeliveryJobId(notification._id),
        });

        await notificationRepository.saveBullMqJobId(
          notification._id,
          job.id,
        );

        requeuedCount += 1;
      } catch (error) {
        skippedCount += 1;

        logger.warn(`⚠️ Stuck notification ${notification._id} could not be requeued: ${error.message}`);
      }
    }

    logger.info(`🔁 Notification requeue sweep complete. Checked=${stuckNotifications.length}, Requeued=${requeuedCount}, Skipped=${skippedCount}`);

    return {
      checkedCount: stuckNotifications.length,
      requeuedCount,
      skippedCount,
      processedAt: new Date().toISOString(),
    };
  }

  async deliverEmailNotification(notification) {
    return getChannel("EMAIL").send(notification);
  }
}

export default new NotificationService();
