import { type RequestHandler, Router } from "express";
import { BOOKING_LIMITS } from "../config/rate-limits.js";
import { createBookingController } from "../controllers/booking.controller.js";
import { limitByUser } from "../middlewares/rate-limit.middleware.js";
import type { RateLimiter } from "../lib/rate-limit/rate-limiter.js";
import type { BookingService } from "../services/booking.service.js";

export function createBookingRouter(deps: {
  service: BookingService;
  limiter: RateLimiter;
  requireAuth: RequestHandler;
}): Router {
  const c = createBookingController(deps.service);
  const router = Router();
  router.post(
    "/api/events/:id/book",
    deps.requireAuth,
    limitByUser(deps.limiter, BOOKING_LIMITS.bookPerUser),
    c.book,
  );
  // Holds share the booking budget: holding is still taking seats.
  router.post(
    "/api/events/:id/hold",
    deps.requireAuth,
    limitByUser(deps.limiter, BOOKING_LIMITS.bookPerUser),
    c.hold,
  );
  router.post("/api/bookings/:id/confirm", deps.requireAuth, c.confirm);
  router.post("/api/bookings/:id/release", deps.requireAuth, c.release);
  router.get("/api/bookings/me", deps.requireAuth, c.mine);
  router.post("/api/bookings/:id/cancel", deps.requireAuth, c.cancel);
  return router;
}
