import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { isApiDocsEnabled } from "../../src/docs/docsRouter.js";

describe("API reference", () => {
  it("serves the OpenAPI document and Swagger UI outside production", async () => {
    const app = createApp();

    const spec = await request(app).get("/api/docs/openapi.json");
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toBe("3.1.0");
    expect(Object.keys(spec.body.paths).length).toBeGreaterThan(40);

    const ui = await request(app).get("/api/docs/").redirects(1);
    expect(ui.status).toBe(200);
    expect(ui.text).toContain("swagger-ui");
  });

  it("is off in production unless API_DOCS_ENABLED=true", () => {
    expect(isApiDocsEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(isApiDocsEnabled({ NODE_ENV: "production", API_DOCS_ENABLED: "true" })).toBe(true);
    expect(isApiDocsEnabled({ NODE_ENV: "development" })).toBe(true);
  });

  it("keeps helmet's default policy on the API itself", async () => {
    const res = await request(createApp()).get("/api/health");
    expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
    // Helmet's default policy blocks inline scripts; only /api/docs relaxes styles.
    expect(res.headers["content-security-policy"]).toContain("script-src 'self'");
    expect(res.headers["content-security-policy"]).toContain("script-src-attr 'none'");
  });
});
