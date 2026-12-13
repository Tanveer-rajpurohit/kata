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
  // "off" only for local e2e runs, which register many accounts from one IP.
  RATE_LIMITS: z.enum(["on", "off"]).default("on"),
  // Number of reverse proxies in front of the API. 0 means X-Forwarded-For is
  // ignored; trusting it without a proxy lets any client pick its own IP.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  // The SPA origin: used for password reset links and the refresh CSRF check.
  APP_URL: z.url().default("http://localhost:3001"),
  // Event photos. All of S3_BUCKET, keys and public URL, or none (uploads off).
  // Dev: MinIO from docker-compose.yml. Prod: AWS S3 (endpoint https://s3.<region>.amazonaws.com).
  // Leave unset for AWS: derived from S3_REGION. Set it for MinIO (dev) or R2.
  S3_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  // Optional: where browsers load photos from, e.g. a CDN. Derived otherwise (s3Urls).
  S3_PUBLIC_URL: z.url().optional(),
  // Unset: no maintenance route (the long-lived server sweeps on a timer instead).
  CRON_SECRET: z.string().min(16).optional(),
  // All optional: without SMTP_HOST reset links go to the dev log mailer.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USERNAME: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM_EMAIL: z.string().optional(),
});

export type Config = z.infer<typeof configSchema>;


export function loadConfig(env: Record<string, string | undefined>): Config {
  // Judge the raw env: NODE_ENV defaults to development, so an unset one must not count as "not production".
  const isExplicitlyNonProd = env.NODE_ENV === "development" || env.NODE_ENV === "test";
  const parsed = configSchema.refine((c) => c.RATE_LIMITS === "on" || isExplicitlyNonProd, {
    message: "can only be off with NODE_ENV=development or test",
    path: ["RATE_LIMITS"],
  }).safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid configuration: ${problems}`);
  }
  return parsed.data;
}

const trimSlash = (url: string) => url.replace(/\/$/, "");

/** API endpoint and public photo base. AWS needs only bucket + region; a custom endpoint serves the bucket as a path. */
export function s3Urls(config: Config): { endpoint: string; publicBaseUrl: string } {
  const bucket = config.S3_BUCKET ?? "";
  if (config.S3_ENDPOINT) {
    const endpoint = trimSlash(config.S3_ENDPOINT);
    return { endpoint, publicBaseUrl: trimSlash(config.S3_PUBLIC_URL ?? `${endpoint}/${bucket}`) };
  }
  return {
    endpoint: `https://s3.${config.S3_REGION}.amazonaws.com`,
    publicBaseUrl: trimSlash(config.S3_PUBLIC_URL ?? `https://${bucket}.s3.${config.S3_REGION}.amazonaws.com`),
  };
}
