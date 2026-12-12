import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError, RateLimitedError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
};

// body-parser errors carry a `type`; map them to our envelope without echoing
// the parser's message (it quotes the offending input).
function fromBodyParser(err: unknown): AppError | undefined {
  const type = typeof err === "object" && err !== null ? (err as { type?: unknown }).type : undefined;
  if (type === "entity.too.large") return new AppError(413, "PAYLOAD_TOO_LARGE", "Request body too large");
  if (type === "entity.parse.failed") return new AppError(400, "VALIDATION_FAILED", "Malformed JSON body");
  return undefined;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const appError = err instanceof AppError ? err : fromBodyParser(err);
  if (appError) {
    if (appError instanceof RateLimitedError) {
      res.setHeader("Retry-After", String(appError.retryAfterSeconds));
    }
    const { code, message, details } = appError;
    res.status(appError.status).json({ error: { code, message, details } });
    return;
  }
  // Detail stays server-side, tied to the request id; the client only ever
  // sees the generic envelope.
  logger.error({ err, reqId: req.requestId }, "unhandled error");
  res.status(500).json({ error: { code: "INTERNAL", message: "Internal server error" } });
};
