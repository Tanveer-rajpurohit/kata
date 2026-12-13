// Vercel entry, bundled by `pnpm build` into dist/vercel.mjs (api/index.mjs re-exports it).
// No listen() and no sweep timer: Vercel Cron calls /api/internal/maintenance instead.
import { buildApi } from "./bootstrap.js";

// Many short-lived instances: few connections each. Use Neon's pooled (-pooler) URL.
const SERVERLESS_POOL_MAX = 3;

export default buildApi(process.env, { poolMax: SERVERLESS_POOL_MAX }).app;
