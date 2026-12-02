import { ZodError } from "zod";

import { AppError, ERROR_CODES } from "../utils/AppError.js";

const formatIssues = (error) =>
  error.issues.map((issue) => ({
    // Only the field path and message are returned. The submitted value is
    // never echoed, so passwords cannot leak through an error response.
    path: issue.path.join("."),
    message: issue.message,
  }));

// validate({ body, params, query }) parses each part with its zod schema.
// Parsed (and unknown-key-stripped) bodies and params replace the originals.
// The parsed query is available as req.validatedQuery because Express 5 makes
// req.query read-only.
export const validate = (schemas) => (req, res, next) => {
  try {
    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        throw new AppError(400, "Invalid id", {
          code: ERROR_CODES.INVALID_ID,
          errors: formatIssues(result.error),
        });
      }
      req.params = result.data;
    }

    for (const part of ["query", "body"]) {
      if (!schemas[part]) continue;

      const result = schemas[part].safeParse(part === "body" ? (req.body ?? {}) : req.query);
      if (!result.success) {
        const errors = formatIssues(result.error);
        // The first problem doubles as the message so simple clients that only
        // show `message` still display something useful.
        throw new AppError(400, errors[0]?.message || "Validation failed", {
          code: ERROR_CODES.VALIDATION_ERROR,
          errors,
        });
      }

      if (part === "body") req.body = result.data;
      else req.validatedQuery = result.data;
    }

    next();
  } catch (error) {
    next(error instanceof ZodError ? new AppError(400, "Validation failed", { errors: formatIssues(error) }) : error);
  }
};

export default validate;
