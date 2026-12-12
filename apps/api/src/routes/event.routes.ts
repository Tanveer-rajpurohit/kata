import express, { type RequestHandler, Router } from "express";
import { createEventController } from "../controllers/event.controller.js";
import type { EventService } from "../services/event.service.js";

/** Visitors see this much of the catalogue before signing up (page 1, up to 20 events). */
export const PUBLIC_EVENTS_LIMIT = 20;

/** Phone photos are 2-4 MB; anything bigger should be resized before upload. */
const MAX_IMAGE_BYTES = "5mb";

/**
 * The first page of upcoming events is a public teaser. Anything beyond it,
 * or any request carrying a token, goes through requireAuth, so a bad token
 * is still a 401 rather than silently treated as anonymous.
 */
function publicFirstPageOr(requireAuth: RequestHandler): RequestHandler {
  return (req, res, next) => {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? PUBLIC_EVENTS_LIMIT);
    const isTeaser = !req.headers.authorization && page === 1 && limit <= PUBLIC_EVENTS_LIMIT;
    if (isTeaser) {
      next();
      return;
    }
    return requireAuth(req, res, next);
  };
}

export function createEventRouter(deps: {
  service: EventService;
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
}): Router {
  const c = createEventController(deps.service);
  const admin = [deps.requireAuth, deps.requireAdmin];
  const router = Router();

  // /search before /:id, or "search" would be read as an id.
  router.get("/api/events", publicFirstPageOr(deps.requireAuth), c.list);
  router.get("/api/events/search", deps.requireAuth, c.search);
  router.get("/api/events/:id", deps.requireAuth, c.get);
  router.post("/api/events", ...admin, c.create);
  router.put("/api/events/:id", ...admin, c.update);
  router.delete("/api/events/:id", ...admin, c.remove);
  router.post("/api/events/:id/add-seats", ...admin, c.addSeats);
  // Raw body only after auth, so anonymous callers can't make us buffer 5 MB.
  router.put("/api/events/:id/image", ...admin, express.raw({ type: () => true, limit: MAX_IMAGE_BYTES }), c.setImage);
  return router;
}
