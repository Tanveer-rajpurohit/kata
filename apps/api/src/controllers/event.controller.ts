import type { RequestHandler } from "express";
import { parseBody } from "../lib/validate.js";
import type { EventService } from "../services/event.service.js";
import {
  addSeatsSchema,
  createEventSchema,
  eventIdSchema,
  listQuerySchema,
  searchQuerySchema,
  updateEventSchema,
} from "../validators/event.validator.js";

export function createEventController(service: EventService) {
  const setImage: RequestHandler = async (req, res) => {
    const { id } = parseBody(eventIdSchema, req.params);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    res.json({ event: await service.setImage(id, body, (req.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase()) });
  };

  const list: RequestHandler = async (req, res) => {
    const { page, limit } = parseBody(listQuerySchema, req.query);
    res.json({ items: await service.search({ page, limit }), page, limit });
  };

  const search: RequestHandler = async (req, res) => {
    const filters = parseBody(searchQuerySchema, req.query);
    res.json({ items: await service.search(filters), page: filters.page, limit: filters.limit });
  };

  const get: RequestHandler = async (req, res) => {
    const { id } = parseBody(eventIdSchema, req.params);
    res.json({ event: await service.get(id) });
  };

  const create: RequestHandler = async (req, res) => {
    const input = parseBody(createEventSchema, req.body);
    res.status(201).json({ event: await service.create(input, req.user!.id) });
  };

  const update: RequestHandler = async (req, res) => {
    const { id } = parseBody(eventIdSchema, req.params);
    const { version, ...changes } = parseBody(updateEventSchema, req.body);
    res.json({ event: await service.update(id, version, changes, req.user!.id) });
  };

  const remove: RequestHandler = async (req, res) => {
    const { id } = parseBody(eventIdSchema, req.params);
    await service.remove(id, req.user!.id);
    res.status(204).end();
  };

  const addSeats: RequestHandler = async (req, res) => {
    const { id } = parseBody(eventIdSchema, req.params);
    const { seats } = parseBody(addSeatsSchema, req.body);
    res.json({ event: await service.addSeats(id, seats, req.user!.id) });
  };

  return { list, search, get, create, update, remove, addSeats, setImage };
}
