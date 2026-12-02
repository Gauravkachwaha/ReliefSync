import crypto from "node:crypto";
import { EventEmitter } from "node:events";

import aiWorkflowCacheService from "./aiWorkflowCacheService.js";
import { getEventsConfig } from "../config/eventsConfig.js";
import { logger } from "../utils/logger.js";

/**
 * Domain events for the live stream.
 *
 * An event is { type, data, audience } where audience says who may see it:
 *   { ngoIds: [], volunteerIds: [], superAdmin: true|false }
 * `data` carries ids and a status only, never personal details: the browser
 * refetches through the normal, authorised API.
 *
 * Delivery is best effort and never blocks or fails the caller. Events are
 * emitted locally and, when Redis is reachable, published so API instances and
 * worker processes reach each other.
 */
class EventBus {
  constructor() {
    this.emitter = new EventEmitter();
    this.emitter.setMaxListeners(0);
    this.instanceId = crypto.randomUUID();
    this.subscriber = null;
    this.subscribing = null;
    // Long-running processes (API, workers) opt in. One-off scripts and tests
    // never open a Redis connection just because a document was saved.
    this.relayEnabled = false;
  }

  enableRelay() {
    this.relayEnabled = true;
  }

  async publish({ type, data = {}, audience = {} }) {
    try {
      const event = {
        type,
        data,
        audience: {
          ngoIds: (audience.ngoIds || []).filter(Boolean).map(String),
          volunteerIds: (audience.volunteerIds || []).filter(Boolean).map(String),
          superAdmin: Boolean(audience.superAdmin),
        },
        at: new Date().toISOString(),
      };

      this.emitter.emit("event", event);
      await this.publishToRedis(event);
    } catch (error) {
      logger.warn({ err: error.message, type }, "Event publish failed");
    }
  }

  async publishToRedis(event) {
    const { redisFanout, channel } = getEventsConfig();
    if (!this.relayEnabled || !redisFanout) return;

    const client = await aiWorkflowCacheService.getClient();
    if (!client) return;

    await client.publish(channel, JSON.stringify({ origin: this.instanceId, event }));
  }

  // Starts listening to other processes' events (API process only, lazily).
  async ensureRedisSubscription() {
    const { redisFanout, channel } = getEventsConfig();
    if (!this.relayEnabled || !redisFanout || this.subscriber) return;

    this.subscribing ||= (async () => {
      try {
        const client = await aiWorkflowCacheService.getClient();
        if (!client) return;

        const subscriber = client.duplicate();
        subscriber.on("error", (error) => logger.warn({ err: error.message }, "Event subscriber error"));
        await subscriber.connect();
        await subscriber.subscribe(channel, (message) => {
          try {
            const { origin, event } = JSON.parse(message);
            // Our own events were already delivered locally.
            if (origin !== this.instanceId) this.emitter.emit("event", event);
          } catch {
            // Ignore malformed messages.
          }
        });
        this.subscriber = subscriber;
      } catch (error) {
        logger.warn({ err: error.message }, "Event stream running without Redis fan-out");
      } finally {
        this.subscribing = null;
      }
    })();

    await this.subscribing;
  }

  subscribe(handler) {
    this.emitter.on("event", handler);
    return () => this.emitter.off("event", handler);
  }

  // Whether `event` may be sent to a connection with this audience.
  static canReceive(event, viewer) {
    if (viewer.superAdmin) return event.audience.superAdmin;
    if (viewer.ngoId && event.audience.ngoIds.includes(String(viewer.ngoId))) return true;
    if (viewer.volunteerId && event.audience.volunteerIds.includes(String(viewer.volunteerId))) return true;
    return false;
  }
}

export { EventBus };
export default new EventBus();
