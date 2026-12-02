// Import this FIRST in the API entry point: it loads .env and validates the
// configuration before any other module reads it at import time.
import "dotenv/config";

import { assertEnvironment } from "./env.js";

assertEnvironment({ role: "api" });
