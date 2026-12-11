import pg from "pg";
import { createApp } from "./app.js";
import { loadConfig } from "./config/index.js";

const config = loadConfig(process.env);
const pool = new pg.Pool({ connectionString: config.DATABASE_URL });

createApp({ config, pool }).listen(config.PORT, () => {
  console.log(`api listening on port ${config.PORT}`);
});
