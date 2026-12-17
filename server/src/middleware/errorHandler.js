export function notFoundHandler(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.path}`);
  error.status = 404;
  next(error);
}

export function errorHandler(error, req, res, next) {
  let status = error.status || 500;
  let message = status >= 500 ? "Internal server error" : error.message;

  if (error.type === "entity.parse.failed") {
    status = 400;
    message = "Request body contains invalid JSON";
  } else if (error.code === 11000) {
    status = 409;
    message = "An account with this email already exists";
  } else if (error.name === "ValidationError") {
    status = 400;
    message = "Request validation failed";
  } else if (error.name === "CastError") {
    status = 400;
    message = "Request contains an invalid identifier";
  }

  if (res.headersSent) {
    return next(error);
  }

  res.status(status).json({ error: message });
}
