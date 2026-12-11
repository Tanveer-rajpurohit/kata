import { expect } from "vitest";
import type { Response } from "supertest";

// Every error uses one envelope: { error: { code, message, details? } }.
export function expectError(res: Response, status: number, code: string) {
  expect({ status: res.status, code: res.body?.error?.code }).toEqual({ status, code });
  expect(typeof res.body.error.message).toBe("string");
}

// A JSON body must never leak internals.
export function expectNoLeak(res: Response) {
  const text = JSON.stringify(res.body);
  expect(text).not.toMatch(/at \w+ \(|node_modules|SELECT |INSERT |UPDATE |password_hash|stack/i);
}
