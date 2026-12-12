import { type RequestHandler, Router } from "express";
import { AppError } from "../lib/errors.js";
import { limitByIp } from "../middlewares/rate-limit.middleware.js";
import type { RateLimiter } from "../lib/rate-limit/rate-limiter.js";
import { AUTH_LIMITS } from "../config/rate-limits.js";
import { createAuthController } from "../controllers/auth.controller.js";
import type { AuthService } from "../services/auth.service.js";

// The refresh cookie is sent automatically, so the routes that read it also
// reject requests whose Origin is not the SPA (CSRF, defence in depth on top
// of SameSite=Strict). Non-browser clients send no Origin and pass.
function sameOriginOnly(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    const origin = req.headers.origin;
    if (origin && origin !== appOrigin) throw new AppError(403, "FORBIDDEN", "Cross-origin request refused");
    next();
  };
}

export function createAuthRouter(deps: {
  service: AuthService;
  limiter: RateLimiter;
  requireAuth: RequestHandler;
  appUrl: string;
  secureCookies: boolean;
}): Router {
  const { limiter } = deps;
  const c = createAuthController(deps.service, { secureCookies: deps.secureCookies });
  const sameOrigin = sameOriginOnly(new URL(deps.appUrl).origin);
  const router = Router();

  router.post("/api/auth/register", limitByIp(limiter, AUTH_LIMITS.registerAttemptsPerIp), c.register);
  router.post("/api/auth/login", limitByIp(limiter, AUTH_LIMITS.loginAttemptsPerIp), c.login);
  router.post("/api/auth/refresh", sameOrigin, limitByIp(limiter, AUTH_LIMITS.refreshPerIp), c.refresh);
  router.post("/api/auth/logout", sameOrigin, c.logout);
  router.post("/api/auth/forgot-password", limitByIp(limiter, AUTH_LIMITS.forgotPerIp), c.forgotPassword);
  router.post("/api/auth/reset-password", limitByIp(limiter, AUTH_LIMITS.resetPerIp), c.resetPassword);
  router.get("/api/auth/me", deps.requireAuth, c.me);
  return router;
}
