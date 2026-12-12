import { z } from "zod";

// bcrypt ignores everything after byte 72, so password limits are in bytes.
const MIN_PASSWORD_BYTES = 8;
const MAX_PASSWORD_BYTES = 72;
const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 100;
// 32 random bytes, base64url: what tokens.ts issues.
const OPAQUE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

const byteLength = (s: string) => Buffer.byteLength(s, "utf8");

// Normalised once here so every lookup and unique check sees the same string.
const email = z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email());

const newPassword = z
  .string()
  .refine((p) => byteLength(p) >= MIN_PASSWORD_BYTES, `must be at least ${MIN_PASSWORD_BYTES} bytes`)
  .refine((p) => byteLength(p) <= MAX_PASSWORD_BYTES, `must be at most ${MAX_PASSWORD_BYTES} bytes`);

export const registerSchema = z.strictObject({
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  email,
  password: newPassword,
});

export const loginSchema = z.strictObject({
  email,
  // Capped so nobody can make the server bcrypt a megabyte.
  password: z
    .string()
    .min(1)
    .refine((p) => byteLength(p) <= MAX_PASSWORD_BYTES, `must be at most ${MAX_PASSWORD_BYTES} bytes`),
});

export const forgotPasswordSchema = z.strictObject({ email });

export const resetPasswordSchema = z.strictObject({
  token: z.string().regex(OPAQUE_TOKEN, "invalid token format"),
  password: newPassword,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
