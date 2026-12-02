const errorMiddleware = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;

  // Full detail stays in the server log only.
  console.error(err?.stack || err);

  res.status(status).json({
    success: false,
    // 4xx messages are written for the client. 5xx messages can carry
    // database, driver or dependency internals, so they are never returned.
    message: status >= 500 ? "Internal Server Error" : err.message || "Request failed",
  });
};

export default errorMiddleware;
