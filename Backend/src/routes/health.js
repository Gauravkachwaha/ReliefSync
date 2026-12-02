import express from "express";
import mongoose from "mongoose";
import aiService from "../services/aiService.js";

const router = express.Router();

router.get("/", (req, res) => {
  res.json({
    status: "OK",
    message: "ReliefSync AI Backend is healthy ✅",
    timestamp: new Date().toISOString(),
  });
});

// Liveness: the process is up and the event loop answers. No dependencies.
router.get("/live", (req, res) => {
  res.json({ status: "OK", uptimeSeconds: Math.round(process.uptime()) });
});

// Readiness: only MongoDB gates traffic. Redis and the AI service fail open
// by design, so their outage must not take the API out of rotation.
router.get("/ready", (req, res) => {
  const mongoReady = mongoose.connection.readyState === 1;

  res.status(mongoReady ? 200 : 503).json({
    status: mongoReady ? "READY" : "NOT_READY",
    checks: { mongo: mongoReady ? "up" : "down" },
  });
});

router.get("/ai-service", async (req, res) => {
  try {
    const data = await aiService.pingFastApiService();

    res.json({
      success: true,
      message: "Express backend is connected to FastAPI AI service",
      data,
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      message: error.message,
    });
  }
});

export default router;
