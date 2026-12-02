// The bootstrap loads .env and validates it before any other module is imported.
import "./src/config/bootstrapApi.js";
import { createApp } from "./src/app.js";
import connectDB from "./src/config/db.js";

const app = createApp();

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(
        `🚀 ReliefSync AI Backend running on http://localhost:${PORT}`,
      );
    });
  } catch (error) {
    console.error("❌ Server failed to start:", error.message);
    process.exit(1);
  }
};

startServer();
