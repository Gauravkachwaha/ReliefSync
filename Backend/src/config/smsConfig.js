const positiveInt = (name, fallback, max) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value >= 1 ? Math.min(value, max) : fallback;
};

export function getSmsConfig() {
  return {
    // Off unless explicitly enabled; nothing is sent by default.
    enabled: String(process.env.NOTIFICATION_SMS_ENABLED || "false").trim().toLowerCase() === "true",
    // Only "mock" exists until a vendor is chosen (decision D8).
    provider: String(process.env.NOTIFICATION_SMS_PROVIDER || "mock").trim().toLowerCase(),
    // Cost control: at most this many SMS per UTC day across the platform.
    dailyCap: positiveInt("NOTIFICATION_SMS_DAILY_CAP", 500, 1_000_000),
    // Shared secret for the delivery-status webhook; the webhook is off when unset.
    webhookSecret: process.env.NOTIFICATION_SMS_WEBHOOK_SECRET || "",
  };
}
