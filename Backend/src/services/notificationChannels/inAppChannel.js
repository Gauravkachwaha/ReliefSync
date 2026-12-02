import { logger } from "../../utils/logger.js";

// The notification row itself is the in-app message; nothing is sent.
const inAppChannel = {
  name: "IN_APP",
  async send(notification) {
    logger.info(`📥 In-app notification stored: ${notification.type}`);
    return {};
  },
};

export default inAppChannel;
