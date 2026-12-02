import { randomUUID } from "node:crypto";

import pino from "pino";
import pinoHttp from "pino-http";

// Fields that must never reach a log line. Paths use pino's redact syntax.
export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["x-tracking-token"]',
  'res.headers["set-cookie"]',
  "*.password",
  "*.refreshToken",
  "*.token",
  "*.accessToken",
  "*.trackingToken",
  "*.guestTrackingToken",
  "*.guestTrackingTokenHash",
  "*.phone",
  "*.email",
];

const SENSITIVE_QUERY = /([?&](?:token|trackingToken|access_token|refresh_token|password)=)[^&#]*/gi;

// Request URLs can carry the deprecated ?token= tracking token.
export const redactUrl = (url = "") => url.replace(SENSITIVE_QUERY, "$1[Redacted]");

const resolveLevel = (env = process.env) => env.LOG_LEVEL || (env.NODE_ENV === "test" ? "silent" : "info");

export const createLogger = ({ stream, level } = {}) =>
  pino(
    {
      level: level || resolveLevel(),
      base: { service: "reliefsync-backend" },
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: { paths: REDACT_PATHS, censor: "[Redacted]" },
    },
    stream,
  );

export const logger = createLogger();

// Accept a caller-supplied id only when it is short and plain, so it cannot be
// used to inject log content; otherwise generate one.
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

export const resolveRequestId = (incoming) => (SAFE_REQUEST_ID.test(incoming || "") ? incoming : randomUUID());

export const createRequestLogger = (baseLogger = logger) =>
  pinoHttp({
    logger: baseLogger,
    genReqId: (req, res) => {
      const id = resolveRequestId(req.headers["x-request-id"]);
      res.setHeader("X-Request-Id", id);
      return id;
    },
    // Keep health probes out of the logs.
    autoLogging: { ignore: (req) => req.url.startsWith("/api/health/live") || req.url.startsWith("/api/health/ready") || req.url === "/api/health" },
    customLogLevel: (req, res, error) => {
      if (error || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
    serializers: {
      req: (req) => ({
        id: req.id,
        method: req.method,
        url: redactUrl(req.url),
        remoteAddress: req.remoteAddress,
        headers: req.headers,
      }),
      res: (res) => ({ statusCode: res.statusCode, headers: res.headers }),
    },
  });
