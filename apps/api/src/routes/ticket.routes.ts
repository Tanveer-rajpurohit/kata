import { type RequestHandler, Router } from "express";
import { parseBody } from "../lib/validate.js";
import type { TicketService } from "../services/ticket.service.js";
import { bookingIdSchema, checkInSchema } from "../validators/booking.validator.js";
import { eventIdSchema } from "../validators/event.validator.js";

export function createTicketRouter(deps: {
  service: TicketService;
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
}): Router {
  const router = Router();

  router.get("/api/bookings/:id/ticket", deps.requireAuth, async (req, res) => {
    const { id } = parseBody(bookingIdSchema, req.params);
    res.json({ ticket: await deps.service.forOwner(id, req.user!.id) });
  });

  router.post("/api/events/:id/check-in", deps.requireAuth, deps.requireAdmin, async (req, res) => {
    const { id } = parseBody(eventIdSchema, req.params);
    const { code } = parseBody(checkInSchema, req.body);
    res.json({ checkIn: await deps.service.checkIn(id, code, req.user!.id) });
  });

  router.get("/api/events/:id/check-ins", deps.requireAuth, deps.requireAdmin, async (req, res) => {
    const { id } = parseBody(eventIdSchema, req.params);
    res.json(await deps.service.entryLog(id));
  });

  return router;
}
