import type { z } from "zod";
import { AppError } from "./errors.js";

// Fail fast at the boundary: one 400 envelope with per-field details.
export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join(".") || unrecognizedKeys(issue) || "body",
      message: issue.message,
    }));
    throw new AppError(400, "VALIDATION_FAILED", "Request validation failed", details);
  }
  return result.data;
}

function unrecognizedKeys(issue: z.core.$ZodIssue): string | undefined {
  return issue.code === "unrecognized_keys" ? issue.keys.join(",") : undefined;
}
