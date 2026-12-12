import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { logger } from "../lib/logger.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Correlates every log line of one request; echoed as X-Request-Id. */
      requestId: string;
    }
  }
}

// Accept an upstream id (load balancer, frontend) only if it is plainly safe
// to put in a log line; anything else gets a fresh UUID.
const SAFE_INCOMING_ID = /^[A-Za-z0-9._-]{1,64}$/;

export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get("X-Request-Id");
  req.requestId = incoming && SAFE_INCOMING_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader("X-Request-Id", req.requestId);

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    logger.info(
      {
        reqId: req.requestId,
        method: req.method,
        // Path only: query strings can carry search text and tokens.
        path: req.path,
        status: res.statusCode,
        ms: Number(process.hrtime.bigint() - startedAt) / 1e6,
        userId: req.user?.id,
      },
      "request",
    );
  });
  next();
};
