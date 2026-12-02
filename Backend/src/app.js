// Load environment variables before any module that reads process.env at import time.
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";

import { createDocsRouter, isApiDocsEnabled } from "./docs/docsRouter.js";
import { createRequestLogger } from "./utils/logger.js";
import metricsService from "./services/metricsService.js";
import { runWithRequestId } from "./utils/requestContext.js";
import errorMiddleware from "./middlewares/errorMiddleware.js";

import healthRoutes from "./routes/health.js";
import eventsRoutes from "./routes/events.js";
import notificationWebhookRoutes from "./routes/notificationWebhooks.js";
import authRoutes from "./routes/auth.js";
import superAdminRoutes from "./routes/superAdmin.js";
import ngoRoutes from "./routes/ngo.js";
import publicComplaintRoutes from "./routes/publicComplaint.js";
import publicNgoRoutes from "./routes/publicNgo.js";
import volunteerRoutes from "./routes/volunteer.js";
import volunteerOfferRoutes from "./routes/volunteerOffer.js";
import volunteerAssignmentRoutes from "./routes/volunteerAssignment.js";
import reportRoutes from "./routes/report.js";
import needRoutes from "./routes/need.js";
import matchingRoutes from "./routes/matching.js";
import assignmentRoutes from "./routes/assignment.js";
import summaryRoutes from "./routes/summary.js";
import dashboardRoutes from "./routes/dashboard.js";

// CORS: local dev + production frontends (comma-separated FRONTEND_URL in .env)
const defaultOrigins = ["http://localhost:3000", "http://localhost:5173", "http://localhost:5174"];

const getAllowedOrigins = () => {
  const extraOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return [...new Set([...defaultOrigins, ...extraOrigins])];
};

// Every router and its mount path. Exported so tests can check the OpenAPI
// spec against the routes that are really mounted.
export const apiMounts = [
  ["/api/health", healthRoutes],
  ["/api/auth", authRoutes],
  ["/api/super-admin", superAdminRoutes],
  ["/api/ngo", ngoRoutes],
  // These two are public. They do not need a login or JWT.
  ["/api/public/complaints", publicComplaintRoutes],
  ["/api/public/ngos", publicNgoRoutes],
  ["/api/volunteers", volunteerRoutes],
  ["/api/volunteer-offers", volunteerOfferRoutes],
  ["/api/volunteer-assignments", volunteerAssignmentRoutes],
  ["/api/reports", reportRoutes],
  ["/api/needs", needRoutes],
  ["/api/matching", matchingRoutes],
  ["/api/assignments", assignmentRoutes],
  ["/api/summaries", summaryRoutes],
  ["/api/dashboard", dashboardRoutes],
  ["/api/events", eventsRoutes],
  ["/api/notifications", notificationWebhookRoutes],
];

export const createApp = () => {
  const app = express();

  // This lets rate limiting see the original user IP after deployment behind a proxy.
  if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  // Interactive API reference. Mounted before the global helmet so only this
  // path gets the relaxed policy Swagger UI needs.
  if (isApiDocsEnabled()) {
    app.use("/api/docs", createDocsRouter());
  }

  // Global middleware
  app.use(helmet());

  app.use(
    cors({
      origin: getAllowedOrigins(),
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Tracking-Token", "X-Request-Id"],
      exposedHeaders: ["X-Request-Id"],
    }),
  );

  // Request id + structured request log (silent when NODE_ENV=test).
  app.use(createRequestLogger());
  app.use((req, res, next) => {
    res.on("finish", () => metricsService.recordRequest(res.statusCode));
    runWithRequestId(req.id, next);
  });
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Routes
  for (const [prefix, router] of apiMounts) {
    app.use(prefix, router);
  }

  // Error middleware must stay last.
  app.use(errorMiddleware);

  return app;
};

export default createApp;
