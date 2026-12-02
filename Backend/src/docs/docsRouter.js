import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";

import { loadOpenApiSpec } from "./openApiSpec.js";

// Docs are on by default outside production. In production they must be
// switched on explicitly with API_DOCS_ENABLED=true.
export const isApiDocsEnabled = (env = process.env) =>
  env.NODE_ENV !== "production" || env.API_DOCS_ENABLED === "true";

export const createDocsRouter = () => {
  const router = express.Router();

  // Swagger UI needs inline styles. The relaxed policy applies to /api/docs
  // only; the rest of the API keeps helmet's defaults.
  router.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
        },
      },
    }),
  );

  router.get("/openapi.json", (req, res) => res.json(loadOpenApiSpec()));
  router.use("/", swaggerUi.serve, swaggerUi.setup(loadOpenApiSpec(), { customSiteTitle: "ReliefSync AI API" }));

  return router;
};
