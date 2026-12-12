import { migrate } from "@repo/db";
import { logger } from "./lib/logger.js";

// Migrations need the schema owner; the API itself runs as app_user, which
// cannot ALTER or CREATE. Use MIGRATION_DATABASE_URL for the owner when the
// two differ (production), DATABASE_URL otherwise (local dev).
const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  logger.error("set MIGRATION_DATABASE_URL or DATABASE_URL");
  process.exit(1);
}
await migrate(url);
logger.info("migrations applied");
