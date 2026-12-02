import NotificationLog from "../../models/NotificationLog.js";
import Volunteer from "../../models/Volunteer.js";
import { getSmsConfig } from "../../config/smsConfig.js";
import { NotificationSkipped } from "./errors.js";
import mockProvider from "./smsProviders/mockProvider.js";

const PROVIDERS = { mock: mockProvider };
const MAX_SMS_CHARS = 320;

const startOfUtcDay = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

// SMS reaches volunteers who have a phone number and gave consent. Anything
// else is skipped (never retried), so no message goes out without consent.
const smsChannel = {
  name: "SMS",
  providers: PROVIDERS,

  async send(notification) {
    const { enabled, provider: providerName, dailyCap } = getSmsConfig();
    if (!enabled) throw new NotificationSkipped("SMS_DISABLED");

    const provider = PROVIDERS[providerName];
    if (!provider) throw new NotificationSkipped("SMS_PROVIDER_NOT_CONFIGURED");

    if (!notification.volunteerId) throw new NotificationSkipped("NO_SMS_RECIPIENT");
    const volunteer = await Volunteer.findById(notification.volunteerId).select("phone smsConsentAt notificationPreferences isActive").lean();
    if (!volunteer?.isActive || !volunteer.phone) throw new NotificationSkipped("NO_PHONE_NUMBER");
    if (!volunteer.smsConsentAt || !volunteer.notificationPreferences?.sms) throw new NotificationSkipped("NO_SMS_CONSENT");

    const sentToday = await NotificationLog.countDocuments({ channel: "SMS", status: "SENT", sentAt: { $gte: startOfUtcDay() } });
    if (sentToday >= dailyCap) throw new NotificationSkipped("SMS_DAILY_CAP_REACHED");

    const text = `${notification.subject}. ${notification.payload?.smsText || "Open ReliefSync to respond."}`.slice(0, MAX_SMS_CHARS);
    // A provider error propagates, so the outbox marks the attempt failed and BullMQ retries it.
    return provider.send({ to: volunteer.phone, text });
  },
};

export default smsChannel;
