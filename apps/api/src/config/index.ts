import { z } from "zod";

const MIN_JWT_SECRET_BYTES = 32;

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string(),
  PORT: z.coerce.number().default(3000),
  JWT_SECRET: z
    .string()
    .refine((secret) => Buffer.byteLength(secret, "utf8") >= MIN_JWT_SECRET_BYTES, {
      message: `must be at least ${MIN_JWT_SECRET_BYTES} bytes`,
    }),
  // Unset: rate limits live in process memory (fine for one dev instance only).
  REDIS_URL: z.string().optional(),
  // Number of reverse proxies in front of the API. 0 means X-Forwarded-For is
  // ignored; trusting it without a proxy lets any client pick its own IP.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  // The SPA origin: used for password reset links and the refresh CSRF check.
  APP_URL: z.url().default("http://localhost:5173"),
  // All optional: without SMTP_HOST reset links go to the dev log mailer.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USERNAME: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM_EMAIL: z.string().optional(),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: Record<string, string | undefined>): Config {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid configuration: ${problems}`);
  }
  return parsed.data;
}
