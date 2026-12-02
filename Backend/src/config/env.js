import { getJwtSecrets } from "./jwtConfig.js";

const isSet = (value) => typeof value === "string" && value.trim() !== "";
const isUrl = (value, protocols) => {
  try {
    return protocols.includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

// Returns a list of human-readable problems. Values are never included, so the
// result is safe to log.
export const validateEnvironment = (env = process.env, _options = {}) => {
  const problems = [];
  const production = env.NODE_ENV === "production";

  const mongo = env.MONGO_URL || env.MONGO_URI || env.MONGODB_URI;
  if (!isSet(mongo)) {
    problems.push("MONGO_URL is required");
  } else if (!isUrl(mongo, ["mongodb:", "mongodb+srv:"])) {
    problems.push("MONGO_URL must be a mongodb:// or mongodb+srv:// URL");
  }

  try {
    getJwtSecrets(env);
    if (!isSet(env.JWT_SECRET)) problems.push("JWT_SECRET is required");
  } catch (error) {
    problems.push(error.message);
  }

  if (env.PORT !== undefined && env.PORT !== "") {
    const port = Number(env.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push("PORT must be an integer from 1 to 65535");
  }

  for (const name of ["AI_SERVICE_URL", "BACKEND_REDIS_URL", "BULLMQ_REDIS_URL"]) {
    if (isSet(env[name]) && !isUrl(env[name], ["http:", "https:", "redis:", "rediss:"])) {
      problems.push(`${name} must be a valid URL`);
    }
  }

  // FRONTEND_URL is deliberately optional: the first deploy has no frontend URL
  // yet (see the README). Without it only localhost origins pass CORS.
  if (isSet(env.FRONTEND_URL)) {
    for (const origin of env.FRONTEND_URL.split(",").map((value) => value.trim()).filter(Boolean)) {
      if (!isUrl(origin, ["http:", "https:"])) problems.push("FRONTEND_URL must be a comma-separated list of http(s) URLs");
    }
  }

  if (production) {
    if (!isSet(env.AI_SERVICE_URL)) problems.push("AI_SERVICE_URL is required in production");
    if (!isSet(env.AI_SERVICE_API_KEY)) problems.push("AI_SERVICE_API_KEY is required in production");
  }

  return problems;
};

// Call once at process start. Prints every problem, then exits non-zero, so a
// bad deployment fails immediately instead of at the first request.
export const assertEnvironment = (options, { env = process.env, exit = (code) => process.exit(code), log = console.error } = {}) => {
  const problems = validateEnvironment(env, options);

  if (problems.length > 0) {
    log(`Invalid environment configuration:\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
    exit(1);
  }

  return problems;
};
