import mongoose from 'mongoose';
import { logger } from "../utils/logger.js";

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URL);
    logger.info("✅ MongoDb is connected successfully 😀")
  } catch (err) {
   logger.error({ err: err.message }, "❌ MongoDB Connection Error");
   process.exit(1);
  }
}

export default connectDB;