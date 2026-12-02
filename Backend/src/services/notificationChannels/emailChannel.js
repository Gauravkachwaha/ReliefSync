import emailService from "../emailService.js";

const emailChannel = {
  name: "EMAIL",
  async send(notification) {
    const recipientEmail = notification.payload?.recipientEmail;

    if (!recipientEmail) {
      throw new Error("Notification is missing payload.recipientEmail for the EMAIL channel");
    }

    await emailService.sendEmail(recipientEmail, notification.subject, notification.message, { throwOnFailure: true });
    return {};
  },
};

export default emailChannel;
