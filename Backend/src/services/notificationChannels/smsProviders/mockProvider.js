import crypto from "node:crypto";

import { logger } from "../../../utils/logger.js";

// Stand-in SMS vendor: accepts every message and returns a message id, so the
// whole path (consent, caps, outbox, status updates) runs end to end without
// sending anything. The number is masked in logs.
const mockProvider = {
  name: "mock",
  async send({ to, text }) {
    logger.info({ to: `******${String(to).slice(-2)}`, chars: text.length }, "📱 [mock SMS] message accepted");
    return { providerMessageId: `mock-${crypto.randomUUID()}`, deliveryStatus: "ACCEPTED" };
  },
};

export default mockProvider;
