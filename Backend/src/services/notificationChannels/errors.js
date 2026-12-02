// Thrown by a channel when a notification must not be sent and must not be
// retried (no consent, channel switched off, daily cap reached, no number).
export class NotificationSkipped extends Error {
  constructor(reason) {
    super(reason);
    this.name = "NotificationSkipped";
    this.reason = reason;
  }
}
