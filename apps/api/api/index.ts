// Vercel entry: vercel.json rewrites every path here; Express routes on the original URL.
// No listen() and no sweep timer: Vercel Cron calls /api/internal/maintenance instead.
import { buildApi } from "../src/bootstrap.js";

// Many short-lived instances: few connections each. Use Neon's pooled (-pooler) URL.
const SERVERLESS_POOL_MAX = 3;

export default buildApi(process.env, { poolMax: SERVERLESS_POOL_MAX }).app;
