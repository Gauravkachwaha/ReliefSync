import http from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import eventBus, { EventBus } from "../../src/services/eventBus.js";
import { authHeader, createNgoMember, createUser, createVolunteerWithAccount } from "../support/factories.js";

// Opens the stream for real and collects what arrives.
const openStream = (server, headers) =>
  new Promise((resolve, reject) => {
    const { port } = server.address();
    const req = http.get({ port, path: "/api/events/stream", headers }, (res) => {
      const stream = { status: res.statusCode, headers: res.headers, text: "", close: () => req.destroy() };
      res.setEncoding("utf8");
      res.on("data", (chunk) => (stream.text += chunk));
      resolve(stream);
    });
    req.on("error", reject);
  });

const until = async (predicate, timeoutMs = 1500) => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error("timed out waiting for stream data");
    await new Promise((r) => setTimeout(r, 15));
  }
};

const settle = () => new Promise((r) => setTimeout(r, 120));

describe("live event stream", () => {
  let server;
  let a;
  let b;
  const streams = [];

  const connect = async (user) => {
    const stream = await openStream(server, authHeader(user));
    streams.push(stream);
    await until(() => stream.text.includes("event: ready"));
    return stream;
  };

  beforeEach(async () => {
    server = createApp().listen(0);
    a = await createNgoMember("admin");
    b = await createNgoMember("admin");
  });

  afterEach(() => {
    streams.splice(0).forEach((s) => s.close());
    server.close();
  });

  it("requires authentication", async () => {
    const res = await openStream(server, {});
    expect(res.status).toBe(401);
    res.close();
  });

  it("sends the right headers for an unbuffered event stream", async () => {
    const stream = await connect(a.user);

    expect(stream.status).toBe(200);
    expect(stream.headers["content-type"]).toContain("text/event-stream");
    expect(stream.headers["x-accel-buffering"]).toBe("no");
    expect(stream.headers["cache-control"]).toContain("no-cache");
  });

  it("delivers an NGO's own event and never another NGO's", async () => {
    const forA = await connect(a.user);
    const forB = await connect(b.user);

    await eventBus.publish({ type: "offer.created", data: { offerId: "o1" }, audience: { ngoIds: [a.ngo._id] } });
    await until(() => forA.text.includes("event: offer.created"));
    await settle();

    expect(forA.text).toContain('"offerId":"o1"');
    expect(forB.text).not.toContain("offer.created");
  });

  it("does not send NGO events to a super admin, only platform events", async () => {
    const superAdmin = await createUser({ role: "super_admin" });
    const stream = await connect(superAdmin);

    await eventBus.publish({ type: "offer.created", data: {}, audience: { ngoIds: [a.ngo._id] } });
    await eventBus.publish({ type: "escalation.opened", data: { escalationId: "e1" }, audience: { superAdmin: true } });
    await until(() => stream.text.includes("event: escalation.opened"));
    await settle();

    expect(stream.text).not.toContain("offer.created");
  });

  it("delivers volunteer events only to the addressed volunteer", async () => {
    const one = await createVolunteerWithAccount(a.ngo);
    const two = await createVolunteerWithAccount(a.ngo);
    const first = await connect(one.user);
    const second = await connect(two.user);

    await eventBus.publish({ type: "offer.created", data: { offerId: "v1" }, audience: { volunteerIds: [one.volunteer._id] } });
    await until(() => first.text.includes('"offerId":"v1"'));
    await settle();

    expect(second.text).not.toContain("offer.created");
  });

  it("keeps an NGO admin out of volunteer-only and platform-only events", async () => {
    const stream = await connect(a.user);

    await eventBus.publish({ type: "x.platform", audience: { superAdmin: true } });
    await eventBus.publish({ type: "x.volunteer", audience: { volunteerIds: ["someone"] } });
    await eventBus.publish({ type: "x.mine", audience: { ngoIds: [a.ngo._id] } });
    await until(() => stream.text.includes("event: x.mine"));

    expect(stream.text).not.toContain("x.platform");
    expect(stream.text).not.toContain("x.volunteer");
  });

  it("sends heartbeats so proxies keep the connection open", async () => {
    process.env.EVENTS_HEARTBEAT_MS = "60";
    const stream = await connect(a.user);

    await until(() => stream.text.includes(": ping"));
    delete process.env.EVENTS_HEARTBEAT_MS;
  });

  it("stops delivering after the client disconnects", async () => {
    const stream = await connect(a.user);
    const before = eventBus.emitter.listenerCount("event");

    stream.close();
    await settle();

    expect(eventBus.emitter.listenerCount("event")).toBeLessThan(before);
  });

  it("does not touch Redis unless the process opted in to the relay", async () => {
    const { default: cache } = await import("../../src/services/aiWorkflowCacheService.js");
    const getClient = vi.spyOn(cache, "getClient");
    process.env.EVENTS_REDIS_ENABLED = "true";

    await eventBus.publish({ type: "x.test", audience: { ngoIds: [a.ngo._id] } });

    expect(getClient).not.toHaveBeenCalled();
    delete process.env.EVENTS_REDIS_ENABLED;
    getClient.mockRestore();
  });

  it("publishing never throws, even with a hostile audience", async () => {
    await expect(eventBus.publish({ type: "x", audience: { ngoIds: [null, undefined, {}] } })).resolves.toBeUndefined();
  });

  describe("canReceive", () => {
    const event = { audience: { ngoIds: ["n1"], volunteerIds: ["v1"], superAdmin: false } };

    it("matches by NGO, volunteer or super-admin audience only", () => {
      expect(EventBus.canReceive(event, { ngoId: "n1" })).toBe(true);
      expect(EventBus.canReceive(event, { ngoId: "n2" })).toBe(false);
      expect(EventBus.canReceive(event, { volunteerId: "v1" })).toBe(true);
      expect(EventBus.canReceive(event, { volunteerId: "v2" })).toBe(false);
      expect(EventBus.canReceive(event, { superAdmin: true })).toBe(false);
      expect(EventBus.canReceive({ audience: { ngoIds: [], volunteerIds: [], superAdmin: true } }, { superAdmin: true })).toBe(true);
      expect(EventBus.canReceive(event, {})).toBe(false);
    });
  });
});
