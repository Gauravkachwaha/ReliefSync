// Development channel: prints the notification. Disabled with NOTIFICATION_CONSOLE_ENABLED=false.
const consoleChannel = {
  name: "CONSOLE",
  async send(notification) {
    if (String(process.env.NOTIFICATION_CONSOLE_ENABLED || "true").trim().toLowerCase() !== "true") {
      throw new Error("Console notification channel is disabled");
    }

    console.log("\n🔔 ReliefSync Notification");
    console.log("----------------------------------------");
    console.log(`Type: ${notification.type}`);
    console.log(`Channel: ${notification.channel}`);
    console.log(`Recipient: ${notification.recipientType}`);
    console.log(`Subject: ${notification.subject}`);
    console.log(`Message: ${notification.message}`);
    if (notification.complaintId) console.log(`Complaint Mongo ID: ${notification.complaintId}`);
    if (notification.ngoCaseOfferId) console.log(`NGO Offer Mongo ID: ${notification.ngoCaseOfferId}`);
    if (notification.volunteerOfferId) console.log(`Volunteer Offer Mongo ID: ${notification.volunteerOfferId}`);
    console.log("----------------------------------------\n");

    return {};
  },
};

export default consoleChannel;
