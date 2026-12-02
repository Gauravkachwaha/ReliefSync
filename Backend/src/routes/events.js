import express from "express";

import protect from "../middlewares/authMiddleware.js";
import { streamEvents } from "../controllers/eventsController.js";

const router = express.Router();

// Any signed-in role; what each one receives is decided by the event audience.
router.get("/stream", protect, streamEvents);

export default router;
