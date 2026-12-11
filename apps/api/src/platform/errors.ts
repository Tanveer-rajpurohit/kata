import type { ErrorRequestHandler, RequestHandler } from "express";

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof AppError) {
    const { code, message, details } = err;
    res.status(err.status).json({ error: { code, message, details } });
    return;
  }
  // Detail stays server-side; the client only ever sees the generic envelope.
  console.error(err);
  res.status(500).json({ error: { code: "INTERNAL", message: "Internal server error" } });
};
