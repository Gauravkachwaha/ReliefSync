import consoleChannel from "./consoleChannel.js";
import inAppChannel from "./inAppChannel.js";
import emailChannel from "./emailChannel.js";
import smsChannel from "./smsChannel.js";

// Every channel implements the same interface:
//   send(notification) -> Promise<{ providerMessageId?: string, deliveryStatus?: string }>
// It throws to signal a retryable failure. A NotificationSkipped error means
// "do not send and do not retry" (for example, no consent).
const CHANNELS = {
  CONSOLE: consoleChannel,
  IN_APP: inAppChannel,
  EMAIL: emailChannel,
  SMS: smsChannel,
};

export const getChannel = (name) => CHANNELS[name] || null;

export class NotificationSkipped extends Error {
  constructor(reason) {
    super(reason);
    this.name = "NotificationSkipped";
    this.reason = reason;
  }
}
