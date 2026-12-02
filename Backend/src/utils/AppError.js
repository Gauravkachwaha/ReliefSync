// Stable, machine-readable error codes returned in the response envelope.
export const ERROR_CODES = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  INVALID_ID: "INVALID_ID",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  RATE_LIMITED: "RATE_LIMITED",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE",
  DEPENDENCY_UNAVAILABLE: "DEPENDENCY_UNAVAILABLE",
  INTERNAL_ERROR: "INTERNAL_ERROR",
};

const STATUS_TO_CODE = {
  400: ERROR_CODES.VALIDATION_ERROR,
  401: ERROR_CODES.UNAUTHENTICATED,
  403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND,
  409: ERROR_CODES.CONFLICT,
  413: ERROR_CODES.PAYLOAD_TOO_LARGE,
  415: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
  429: ERROR_CODES.RATE_LIMITED,
  502: ERROR_CODES.DEPENDENCY_UNAVAILABLE,
  503: ERROR_CODES.DEPENDENCY_UNAVAILABLE,
  504: ERROR_CODES.DEPENDENCY_UNAVAILABLE,
};

export const codeForStatus = (status) =>
  STATUS_TO_CODE[status] || (status >= 500 ? ERROR_CODES.INTERNAL_ERROR : ERROR_CODES.VALIDATION_ERROR);

// An error that is safe to show to the client: `message` and `errors` are
// returned as written. Plain Errors with a `status` still work (legacy) and
// get a code derived from the status.
export class AppError extends Error {
  constructor(status, message, { code, errors } = {}) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code || codeForStatus(status);
    if (errors) this.errors = errors;
  }

  static badRequest(message, options) {
    return new AppError(400, message, options);
  }

  static invalidId(message = "Invalid id") {
    return new AppError(400, message, { code: ERROR_CODES.INVALID_ID });
  }

  static unauthenticated(message = "Authentication required") {
    return new AppError(401, message);
  }

  static forbidden(message = "You do not have permission to do this") {
    return new AppError(403, message);
  }

  static notFound(message = "Not found") {
    return new AppError(404, message);
  }

  static conflict(message = "Conflict") {
    return new AppError(409, message);
  }
}

export default AppError;
