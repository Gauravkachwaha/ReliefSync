import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parse } from "yaml";

const specDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../openapi");

const read = (file) => parse(fs.readFileSync(path.join(specDir, file), "utf8"));

let cached = null;

// The spec is split by area: base.yaml holds info and shared components and
// every paths-*.yaml file contributes operations. They are merged on load.
export const loadOpenApiSpec = () => {
  if (cached) return cached;

  const spec = read("base.yaml");
  spec.paths = {};

  for (const file of fs.readdirSync(specDir).filter((name) => name.startsWith("paths-")).sort()) {
    for (const [route, operations] of Object.entries(read(file).paths)) {
      spec.paths[route] = { ...(spec.paths[route] || {}), ...operations };
    }
  }

  cached = spec;
  return spec;
};

// Express style `/api/x/:id` -> OpenAPI style `/api/x/{id}`.
export const toOpenApiPath = (expressPath) => expressPath.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
