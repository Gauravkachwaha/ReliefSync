import { describe, expect, it } from "vitest";

import { apiMounts } from "../../src/app.js";
import { loadOpenApiSpec, toOpenApiPath } from "../../src/docs/openApiSpec.js";

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"];

const mountedOperations = () => {
  const operations = new Set();

  for (const [prefix, router] of apiMounts) {
    for (const layer of router.stack) {
      if (!layer.route) continue;

      const routePath = layer.route.path === "/" ? "" : layer.route.path;
      for (const method of Object.keys(layer.route.methods)) {
        operations.add(`${method.toUpperCase()} ${toOpenApiPath(prefix + routePath)}`);
      }
    }
  }

  return operations;
};

const documentedOperations = () => {
  const operations = new Set();

  for (const [route, item] of Object.entries(loadOpenApiSpec().paths)) {
    for (const method of HTTP_METHODS) {
      if (item[method]) operations.add(`${method.toUpperCase()} ${route}`);
    }
  }

  return operations;
};

describe("OpenAPI spec", () => {
  it("documents every mounted route", () => {
    const documented = documentedOperations();
    const missing = [...mountedOperations()].filter((operation) => !documented.has(operation));

    expect(missing, `Add these to Backend/openapi/paths-*.yaml: ${missing.join(", ")}`).toEqual([]);
  });

  it("lists no route that does not exist", () => {
    const mounted = mountedOperations();
    const stale = [...documentedOperations()].filter((operation) => !mounted.has(operation));

    expect(stale, `Remove or fix these in the spec: ${stale.join(", ")}`).toEqual([]);
  });

  it("gives every operation a summary, a tag and a success response", () => {
    for (const [route, item] of Object.entries(loadOpenApiSpec().paths)) {
      for (const method of HTTP_METHODS.filter((name) => item[name])) {
        const operation = item[method];
        const label = `${method.toUpperCase()} ${route}`;

        expect(operation.summary, label).toBeTruthy();
        expect(operation.tags?.length, label).toBeGreaterThan(0);
        expect(Object.keys(operation.responses).some((code) => code.startsWith("2")), label).toBe(true);
      }
    }
  });

  // Machine-to-machine webhooks authenticate with a shared secret header instead.
  const SECRET_HEADER_ROUTES = ["/api/notifications/sms-status"];

  it("requires a bearer token on every operation outside /api/public, /api/health and /api/auth", () => {
    for (const [route, item] of Object.entries(loadOpenApiSpec().paths)) {
      if (/^\/api\/(public|health|auth)\b/.test(route)) continue;
      if (SECRET_HEADER_ROUTES.includes(route)) {
        expect(item.post.parameters.some((p) => p.name === "X-Webhook-Secret" && p.required)).toBe(true);
        continue;
      }

      for (const method of HTTP_METHODS.filter((name) => item[name])) {
        expect(item[method].security, `${method.toUpperCase()} ${route}`).toEqual([{ bearerAuth: [] }]);
      }
    }
  });

  it("only references components that exist", () => {
    const spec = loadOpenApiSpec();
    const refs = [...JSON.stringify(spec).matchAll(/"\$ref":"#\/components\/(\w+)\/(\w+)"/g)];

    expect(refs.length).toBeGreaterThan(0);
    for (const [, group, name] of refs) {
      expect(spec.components[group]?.[name], `#/components/${group}/${name}`).toBeDefined();
    }
  });
});
