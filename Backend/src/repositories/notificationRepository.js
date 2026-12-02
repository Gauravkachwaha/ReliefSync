import NotificationLog from "../models/NotificationLog.js";

class NotificationRepository {
  async create(notificationData) {
    return await NotificationLog.create(notificationData);
  }

  async createIfAbsent(notificationData) {
    const idempotencyKey = String(notificationData.idempotencyKey || "").trim();

    if (!idempotencyKey) {
      const notification = await this.create(notificationData);

      return {
        notification,
        created: true,
      };
    }

    const existingNotification = await NotificationLog.findOne({
      idempotencyKey,
    });

    if (existingNotification) {
      return {
        notification: existingNotification,
        created: false,
      };
    }

    try {
      const notification = await NotificationLog.create({
        ...notificationData,
        idempotencyKey,
      });

      return {
        notification,
        created: true,
      };
    } catch (error) {
      if (error?.code !== 11000) {
        throw error;
      }

      const notification = await NotificationLog.findOne({
        idempotencyKey,
      });

      if (!notification) {
        throw error;
      }

      return {
        notification,
        created: false,
      };
    }
  }

  async findById(notificationId) {
    return await NotificationLog.findById(notificationId);
  }

  async updateById(notificationId, updateData) {
    return await NotificationLog.findByIdAndUpdate(notificationId, updateData, {
      returnDocument: "after",
      runValidators: true,
    });
  }

  async claimForProcessing(notificationId) {
    return await NotificationLog.findOneAndUpdate(
      {
        _id: notificationId,
        status: {
          $in: ["QUEUED", "FAILED"],
        },
      },
      {
        $set: {
          status: "PROCESSING",
          lastAttemptAt: new Date(),
        },

        $inc: {
          deliveryAttempts: 1,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  async markSent(notificationId, { providerMessageId = null, deliveryStatus = null } = {}) {
    return await NotificationLog.findByIdAndUpdate(
      notificationId,
      {
        $set: {
          status: "SENT",
          sentAt: new Date(),
          failedAt: null,
          lastError: null,
          providerMessageId,
          deliveryStatus,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  // Deliberately not sent: final, no retry, reason kept for the audit log.
  async markSkipped(notificationId, reason) {
    return await NotificationLog.findByIdAndUpdate(
      notificationId,
      { $set: { status: "CANCELLED", skipReason: String(reason).slice(0, 100), lastError: null } },
      { returnDocument: "after", runValidators: true },
    );
  }

  // Provider callbacks may arrive late, twice or out of order: only move an
  // ACCEPTED message to a final state, never back.
  async updateDeliveryStatus(providerMessageId, deliveryStatus) {
    return await NotificationLog.findOneAndUpdate(
      { providerMessageId, deliveryStatus: { $in: [null, "ACCEPTED"] } },
      { $set: { deliveryStatus, ...(deliveryStatus === "DELIVERED" && { deliveredAt: new Date() }) } },
      { returnDocument: "after" },
    );
  }

  async markFailed(notificationId, errorMessage) {
    return await NotificationLog.findByIdAndUpdate(
      notificationId,
      {
        $set: {
          status: "FAILED",
          failedAt: new Date(),
          lastError: String(errorMessage || "Unknown error").slice(0, 1000),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  async markQueueError(notificationId, errorMessage) {
    return await NotificationLog.findByIdAndUpdate(
      notificationId,
      {
        $set: {
          status: "QUEUED",
          lastError: String(errorMessage || "Queue error").slice(0, 1000),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  async findStuckQueued(cutoffDate, limit) {
    return await NotificationLog.find({
      status: "QUEUED",
      bullMqJobId: null,
      createdAt: {
        $lte: cutoffDate,
      },
    })
      .sort({
        createdAt: 1,
      })
      .limit(limit)
      .lean();
  }

  async saveBullMqJobId(notificationId, jobId) {
    return await NotificationLog.findByIdAndUpdate(
      notificationId,
      {
        $set: {
          bullMqJobId: String(jobId),
          lastError: null,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }
}

export default new NotificationRepository();
