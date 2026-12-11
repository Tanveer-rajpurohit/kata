import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";

describe("unknown route", () => {
  const { app, pool } = buildTestApp();

  afterAll(async () => {
    await pool.end();
  });

  it("should return 404 NOT_FOUND in the error envelope", async () => {
    const response = await request(app).get("/does-not-exist");

    expect({
      status: response.status,
      code: response.body?.error?.code,
      hasMessage:
        typeof response.body?.error?.message === "string" &&
        response.body.error.message.length > 0,
    }).toEqual({ status: 404, code: "NOT_FOUND", hasMessage: true });
  });
});
