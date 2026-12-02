import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("harness smoke", () => {
  it("serves the health endpoint", async () => {
    const res = await request(createApp()).get("/api/health");
    expect(res.status).toBe(200);
  });
});
