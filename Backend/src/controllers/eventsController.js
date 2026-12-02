import jwt from "jsonwebtoken";

import eventBus, { EventBus } from "../services/eventBus.js";
import volunteerRepository from "../repositories/volunteerRepository.js";
import { getEventsConfig } from "../config/eventsConfig.js";

const sseFrame = (type, payload) => `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;

// Server-sent events scoped to who is asking: an NGO user sees only its own
// NGO's events, a volunteer only their own, a super admin only platform events.
const streamEvents = async (req, res) => {
  const viewer = { superAdmin: req.user.role === "super_admin", ngoId: null, volunteerId: null };

  if (req.user.role === "volunteer") {
    const volunteer = await volunteerRepository.findByUserId(req.user.id, req.user.ngoId);
    viewer.volunteerId = volunteer?._id ? String(volunteer._id) : null;
  } else if (!viewer.superAdmin) {
    viewer.ngoId = req.user.ngoId;
  }

  res.status(200).set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    // Stops nginx-style proxies from buffering the stream.
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write("retry: 5000\n\n");
  res.write(sseFrame("ready", { at: new Date().toISOString() }));

  const unsubscribe = eventBus.subscribe((event) => {
    if (EventBus.canReceive(event, viewer)) res.write(sseFrame(event.type, { ...event.data, at: event.at }));
  });
  eventBus.ensureRedisSubscription();

  const { heartbeatMs } = getEventsConfig();
  const heartbeat = setInterval(() => res.write(": ping\n\n"), heartbeatMs);

  // Close when the access token expires so a stale session cannot keep listening.
  const expiresAt = jwt.decode(req.headers.authorization.split(" ")[1])?.exp;
  const expiry = expiresAt
    ? setTimeout(() => {
        res.write(sseFrame("auth.expired", {}));
        res.end();
      }, Math.max(0, expiresAt * 1000 - Date.now()))
    : null;

  req.on("close", () => {
    clearInterval(heartbeat);
    if (expiry) clearTimeout(expiry);
    unsubscribe();
  });
};

export { streamEvents };
