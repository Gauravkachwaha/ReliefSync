// Import this FIRST in worker entry points (loads .env, then validates).
import "dotenv/config";

import { assertEnvironment } from "./env.js";

assertEnvironment({ role: "worker" });
