import fs from "node:fs";
import path from "node:path";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { authHeader, createNgoMember } from "../support/factories.js";

describe("needs, reports, matching and summary validation", () => {
  let app;
  let admin;

  beforeEach(async () => {
    app = createApp();
    ({ user: admin } = await createNgoMember("admin"));
  });

  const asAdmin = (method, url) => request(app)[method](url).set(authHeader(admin));

  it("rejects malformed ids with INVALID_ID", async () => {
    for (const url of ["/api/needs/xyz", "/api/reports/xyz", "/api/matching/needs/xyz/recommendations"]) {
      const res = await asAdmin("get", url);
      expect(res.status, url).toBe(400);
      expect(res.body.code, url).toBe("INVALID_ID");
    }
  });

  it("returns 404 for an unknown need or report", async () => {
    const missing = "d".repeat(24);

    expect((await asAdmin("get", `/api/needs/${missing}`)).status).toBe(404);
    expect((await asAdmin("get", `/api/reports/${missing}`)).status).toBe(404);
    expect((await asAdmin("get", `/api/matching/needs/${missing}/recommendations`)).status).toBe(404);
    expect((await asAdmin("post", "/api/summaries/generate").send({ needId: missing })).status).toBe(404);
  });

  it("validates the summary body", async () => {
    const res = await asAdmin("post", "/api/summaries/generate").send({ needId: { $ne: null } });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it.each([
    [{}, "Title is required"],
    [{ title: "Flood" }, "Title and description content (text) are required"],
    [{ title: "T".repeat(201), rawText: "x" }, "Title must be at most 200 characters"],
    [{ title: { $ne: "" }, rawText: "x" }, "Title must be a string"],
  ])("rejects text report %j", async (body, message) => {
    const res = await asAdmin("post", "/api/reports/text").send(body);

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(message);
  });

  it("rejects a .pdf whose content is not a PDF with 415 and deletes the upload", async () => {
    const dir = path.join(process.cwd(), "uploads/reports");
    fs.mkdirSync(dir, { recursive: true });
    const before = new Set(fs.readdirSync(dir));

    const res = await asAdmin("post", "/api/reports/pdf")
      .field("title", "Report")
      .attach("pdf", Buffer.from("this is plain text, not a PDF"), "fake.pdf");

    expect(res.status).toBe(415);

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fs.readdirSync(dir).filter((name) => !before.has(name))).toEqual([]);
  });

  it("rejects a non-PDF upload with 415 and a PDF without a title with 400, removing the file", async () => {
    const dir = path.join(process.cwd(), "uploads/reports");
    fs.mkdirSync(dir, { recursive: true });
    const before = new Set(fs.readdirSync(dir));

    const notPdf = await asAdmin("post", "/api/reports/pdf")
      .field("title", "Report")
      .attach("pdf", Buffer.from("hello"), "notes.txt");
    expect(notPdf.status).toBe(415);

    const noTitle = await asAdmin("post", "/api/reports/pdf").attach("pdf", Buffer.from("%PDF-1.4"), "a.pdf");
    expect(noTitle.status).toBe(400);

    const noFile = await asAdmin("post", "/api/reports/pdf").field("title", "Report");
    expect(noFile.status).toBe(400);
    expect(noFile.body.message).toBe("Title and PDF file are required");

    // Give the asynchronous unlink a moment, then confirm nothing was left behind.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fs.readdirSync(dir).filter((name) => !before.has(name))).toEqual([]);
  });
});
