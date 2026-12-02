import { AppError, ERROR_CODES, codeForStatus } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

// Converts the many error shapes the stack can throw into one
// { status, code, message, errors? } description. Anything unrecognised is an
// internal error and its message is never sent to the client.
export const describeError = (err) => {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, errors: err.errors };
  }

  // Mongoose: bad ObjectId or value cast.
  if (err?.name === "CastError") {
    return {
      status: 400,
      code: ERROR_CODES.INVALID_ID,
      message: `Invalid value for ${err.path || "field"}`,
    };
  }

  // Mongoose schema validation.
  if (err?.name === "ValidationError" && err.errors) {
    return {
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Validation failed",
      errors: Object.values(err.errors).map((item) => ({
        path: item.path,
        message: item.name === "CastError" ? `Invalid value for ${item.path}` : item.message,
      })),
    };
  }

  // MongoDB duplicate key.
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0];
    return {
      status: 409,
      code: ERROR_CODES.CONFLICT,
      message: field ? `A record with this ${field} already exists` : "A record with these details already exists",
    };
  }

  // Multer upload limits.
  if (err?.name === "MulterError") {
    if (err.code === "LIMIT_FILE_SIZE") {
      return { status: 413, code: ERROR_CODES.PAYLOAD_TOO_LARGE, message: "Uploaded file is too large" };
    }
    return { status: 400, code: ERROR_CODES.VALIDATION_ERROR, message: "Invalid file upload" };
  }

  // body-parser (express.json / urlencoded).
  if (err?.type === "entity.too.large") {
    return { status: 413, code: ERROR_CODES.PAYLOAD_TOO_LARGE, message: "Request body is too large" };
  }
  if (err?.type === "entity.parse.failed") {
    return { status: 400, code: ERROR_CODES.VALIDATION_ERROR, message: "Request body is not valid JSON" };
  }

  // Legacy errors that carry only a status (controllers and services).
  if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 600) {
    return {
      status: err.status,
      code: err.code && typeof err.code === "string" ? err.code : codeForStatus(err.status),
      message: err.message,
      errors: err.errors,
    };
  }

  return { status: 500, code: ERROR_CODES.INTERNAL_ERROR, message: "Internal Server Error" };
};

const errorMiddleware = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const described = describeError(err);

  // Full detail stays in the server log only, tagged with the request id.
  if (described.status >= 500) {
    (req.log || logger).error({ err, requestId: req.id }, "request failed");
  }

  const body = {
    success: false,
    // 5xx messages can carry database, driver or dependency internals.
    message: described.status >= 500 ? "Internal Server Error" : described.message || "Request failed",
    code: described.status >= 500 && described.code !== ERROR_CODES.DEPENDENCY_UNAVAILABLE
      ? ERROR_CODES.INTERNAL_ERROR
      : described.code,
  };

  if (described.errors?.length) {
    body.errors = described.errors;
  }

  res.status(described.status).json(body);
};

export default errorMiddleware;
