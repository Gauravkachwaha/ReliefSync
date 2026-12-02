import { describe, it, expect } from "vitest";
import request from "supertest";
import mongoose from "mongoose";

import { createApp } from "../../src/app.js";

describe("health probes", () => {
  it("live answers 200 without touching any dependency", async () => {
    const res = await request(createApp()).get("/api/health/live");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("OK");
  });

  it("ready returns 200 while MongoDB is connected", async () => {
    const res = await request(createApp()).get("/api/health/ready");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "READY", checks: { mongo: "up" } });
  });

  it("ready returns 503 when MongoDB is not connected", async () => {
    // readyState is a prototype getter; shadow it on the instance, then remove the shadow.
    Object.defineProperty(mongoose.connection, "readyState", { value: 0, configurable: true });

    let res;
    try {
      res = await request(createApp()).get("/api/health/ready");
    } finally {
      delete mongoose.connection.readyState;
    }

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "NOT_READY", checks: { mongo: "down" } });
  });
});
