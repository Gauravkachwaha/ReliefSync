import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import errorMiddleware from "../../src/middlewares/errorMiddleware.js";
import validate from "../../src/middlewares/validate.js";
import { email, idParams, pagination, requiredText, secret } from "../../src/validators/common.js";

const build = (schemas) => {
  const app = express();
  app.use(express.json());
  app.post("/items/:id", validate(schemas), (req, res) =>
    res.json({ body: req.body, params: req.params, query: req.validatedQuery }),
  );
  app.use(errorMiddleware);
  return app;
};

const schemas = {
  params: idParams("id"),
  query: pagination,
  body: z.object({ name: requiredText(10, "Name"), email, password: secret(20, { min: 8 }) }),
};

const validId = "a".repeat(24);
const validBody = { name: "Asha", email: "a@b.co", password: "longenough" };

describe("validate middleware", () => {
  it("passes valid input and strips unknown keys", async () => {
    const res = await request(build(schemas)).post(`/items/${validId}?page=2`).send({ ...validBody, role: "admin" });

    expect(res.status).toBe(200);
    expect(res.body.body).toEqual(validBody);
    expect(res.body.query).toEqual({ page: 2, limit: 20 });
  });

  it("rejects a bad id with 400 INVALID_ID", async () => {
    const res = await request(build(schemas)).post("/items/xyz").send(validBody);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_ID");
  });

  it("returns field errors without echoing submitted values", async () => {
    const res = await request(build(schemas))
      .post(`/items/${validId}`)
      .send({ name: { $ne: null }, email: "nope", password: "short" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(res.body.errors.map((e) => e.path).sort()).toEqual(["email", "name", "password"]);
    expect(JSON.stringify(res.body)).not.toContain("short");
  });

  it("rejects out-of-range pagination", async () => {
    const res = await request(build(schemas)).post(`/items/${validId}?limit=1000`).send(validBody);

    expect(res.status).toBe(400);
    expect(res.body.errors[0].path).toBe("limit");
  });

  it("accepts Hindi text within the bound", async () => {
    const res = await request(build(schemas))
      .post(`/items/${validId}`)
      .send({ ...validBody, name: "आशा देवी" });

    expect(res.status).toBe(200);
  });
});
