import { describe, expect, it } from "vitest";
import { registerSchema } from "../../../apps/api/src/modules/identity/identity.schemas.js";

const valid = { name: "Asha", email: "asha@example.com", password: "correct-horse-battery" };
const fieldErrors = (input: unknown) => {
  const result = registerSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
};

describe("registerSchema", () => {
  it("should accept a valid registration", () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["missing @", "asha.example.com"],
    ["empty", ""],
    ["too long", `${"a".repeat(250)}@x.io`],
  ])("should reject an email that is %s", (_label, email) => {
    expect(fieldErrors({ ...valid, email })).toContain("email");
  });

  it("should reject a password shorter than 8 bytes", () => {
    expect(fieldErrors({ ...valid, password: "1234567" })).toContain("password");
  });

  it("should accept a password of exactly 72 bytes", () => {
    expect(registerSchema.safeParse({ ...valid, password: "a".repeat(72) }).success).toBe(true);
  });

  // bcrypt silently ignores bytes after 72, so the limit is bytes, not characters:
  // 25 "₹" characters are 75 bytes.
  it("should reject a password longer than 72 bytes even when it is fewer characters", () => {
    expect(fieldErrors({ ...valid, password: "₹".repeat(25) })).toContain("password");
  });

  it("should reject a blank name", () => {
    expect(fieldErrors({ ...valid, name: "   " })).toContain("name");
  });

  it("should reject unknown fields such as role", () => {
    expect(registerSchema.safeParse({ ...valid, role: "ADMIN" }).success).toBe(false);
  });
});
