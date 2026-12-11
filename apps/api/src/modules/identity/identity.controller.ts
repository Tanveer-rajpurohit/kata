import type { RequestHandler } from "express";
import { z } from "zod";
import type { IdentityService } from "./identity.service.js";

const registerSchema = z.object({
  name: z.string(),
  email: z.string(),
  password: z.string(),
});

export function createIdentityController(service: IdentityService) {
  const register: RequestHandler = async (req, res) => {
    const input = registerSchema.parse(req.body);
    const { user, token } = await service.register(input);
    const { id, name, email, role, createdAt } = user;
    res.status(201).json({ user: { id, name, email, role, createdAt }, token });
  };

  return { register };
}
