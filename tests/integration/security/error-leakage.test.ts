import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { errorHandler } from "../../../apps/api/src/middlewares/error.middleware.js";

describe("unexpected error", () => {
  it("should return 500 INTERNAL with no stack trace or SQL in the body", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const app = express();
    app.get("/boom", async () => {
      throw new Error('relation "users" does not exist: SELECT password_hash FROM users');
    });
    app.use(errorHandler);

    const response = await request(app).get("/boom");
    const serialized = JSON.stringify(response.body);

    expect({
      status: response.status,
      code: response.body?.error?.code,
      leaks: ["SELECT", "users", "stack", "at "].filter((needle) => serialized.includes(needle)),
    }).toEqual({ status: 500, code: "INTERNAL", leaks: [] });
  });
});
