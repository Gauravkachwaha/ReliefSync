// Load environment variables before any module that reads process.env at import time.
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import errorMiddleware from "./middlewares/errorMiddleware.js";

import healthRoutes from "./routes/health.js";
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

export const createApp = () => {
  const app = express();

  // This lets rate limiting see the original user IP after deployment behind a proxy.
  if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  // Global middleware
  app.use(helmet());

  app.use(
    cors({
      origin: getAllowedOrigins(),
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Tracking-Token"],
    }),
  );

  if (process.env.NODE_ENV !== "test") {
    app.use(morgan("dev"));
  }
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Routes
  app.use("/api/health", healthRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/super-admin", superAdminRoutes);
  app.use("/api/ngo", ngoRoutes);

  // This route is public. It does not need a login or JWT.
  app.use("/api/public/complaints", publicComplaintRoutes);
  app.use("/api/public/ngos", publicNgoRoutes);

  app.use("/api/volunteers", volunteerRoutes);
  app.use("/api/volunteer-offers", volunteerOfferRoutes);
  app.use("/api/volunteer-assignments", volunteerAssignmentRoutes);

  app.use("/api/reports", reportRoutes);
  app.use("/api/needs", needRoutes);
  app.use("/api/matching", matchingRoutes);
  app.use("/api/assignments", assignmentRoutes);
  app.use("/api/summaries", summaryRoutes);
  app.use("/api/dashboard", dashboardRoutes);

  // Error middleware must stay last.
  app.use(errorMiddleware);

  return app;
};

export default createApp;
