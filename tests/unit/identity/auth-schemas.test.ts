import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "../../../apps/api/src/validators/auth.validator.js";

describe("auth schemas", () => {
  it("should trim and lowercase the email on register and login", () => {
    const reg = registerSchema.parse({ name: " Asha ", email: " Asha@Example.COM ", password: "correct-horse-battery" });
    const log = loginSchema.parse({ email: "Asha@Example.COM", password: "x" });
    expect([reg.email, reg.name, log.email]).toEqual(["asha@example.com", "Asha", "asha@example.com"]);
  });

  // Login must not run bcrypt on a 1 MB string.
  it("should reject a login password over 72 bytes before hashing", () => {
    expect(loginSchema.safeParse({ email: "a@example.com", password: "a".repeat(73) }).success).toBe(false);
  });

  it("should reject an empty login password", () => {
    expect(loginSchema.safeParse({ email: "a@example.com", password: "" }).success).toBe(false);
  });

  it("should require a valid email for forgot-password", () => {
    expect(forgotPasswordSchema.safeParse({ email: "nope" }).success).toBe(false);
  });

  it.each([
    ["a short token", { token: "abc", password: "correct-horse-battery" }],
    ["a weak password", { token: "A".repeat(43), password: "short" }],
    ["unknown fields", { token: "A".repeat(43), password: "correct-horse-battery", email: "a@b.co" }],
  ])("should reject a reset with %s", (_label, body) => {
    expect(resetPasswordSchema.safeParse(body).success).toBe(false);
  });
});
