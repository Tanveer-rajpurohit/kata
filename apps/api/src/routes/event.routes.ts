import { type RequestHandler, Router } from "express";
import { createEventController } from "../controllers/event.controller.js";
import type { EventService } from "../services/event.service.js";

export function createEventRouter(deps: {
  service: EventService;
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
}): Router {
  const c = createEventController(deps.service);
  const admin = [deps.requireAuth, deps.requireAdmin];
  const router = Router();

  // /search before /:id, or "search" would be read as an id.
  router.get("/api/events", deps.requireAuth, c.list);
  router.get("/api/events/search", deps.requireAuth, c.search);
  router.get("/api/events/:id", deps.requireAuth, c.get);
  router.post("/api/events", ...admin, c.create);
  router.put("/api/events/:id", ...admin, c.update);
  router.delete("/api/events/:id", ...admin, c.remove);
  router.post("/api/events/:id/add-seats", ...admin, c.addSeats);
  return router;
}
