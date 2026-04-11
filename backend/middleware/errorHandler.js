/**
 * Global error handler middleware
 */

function errorHandler(err, req, res, next) {
  console.error(`[Error] ${req.method} ${req.url} →`, err.message);

  const status = err.statusCode || err.status || 500;
  const message = err.message || "Internal server error";

  res.status(status).json({
    error: message,
    path: req.url,
    method: req.method,
    timestamp: new Date().toISOString(),
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
}

module.exports = errorHandler;
