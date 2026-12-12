import type { RequestHandler } from "express";
import { parseBody } from "../lib/validate.js";
import type { BookingService, BookMode } from "../services/booking.service.js";
import {
  bookingIdSchema,
  bookTicketsSchema,
  idempotencyKeySchema,
  myBookingsQuerySchema,
} from "../validators/booking.validator.js";
import { eventIdSchema } from "../validators/event.validator.js";

export function createBookingController(service: BookingService) {
  const reserve = (mode: BookMode): RequestHandler => async (req, res) => {
    const { id: eventId } = parseBody(eventIdSchema, req.params);
    const { tickets } = parseBody(bookTicketsSchema, req.body);
    // The header is optional; validate it only when sent.
    const rawKey = req.get("Idempotency-Key");
    const idempotencyKey = rawKey === undefined ? undefined : parseBody(idempotencyKeySchema, rawKey);
    const result = await service.book({ mode, userId: req.user!.id, eventId, tickets, idempotencyKey });
    res.status(result.status).json(result.body);
  };

  const cancel: RequestHandler = async (req, res) => {
    const { id } = parseBody(bookingIdSchema, req.params);
    res.json({ booking: await service.cancel(id, req.user!.id) });
  };

  const confirm: RequestHandler = async (req, res) => {
    const { id } = parseBody(bookingIdSchema, req.params);
    res.json({ booking: await service.confirmHold(id, req.user!.id) });
  };

  const release: RequestHandler = async (req, res) => {
    const { id } = parseBody(bookingIdSchema, req.params);
    res.json({ booking: await service.releaseHold(id, req.user!.id) });
  };

  const mine: RequestHandler = async (req, res) => {
    const { page, limit } = parseBody(myBookingsQuerySchema, req.query);
    res.json({ items: await service.listMine(req.user!.id, page, limit), page, limit });
  };

  return { book: reserve("book"), hold: reserve("hold"), confirm, release, cancel, mine };
}
