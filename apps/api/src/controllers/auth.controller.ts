import type { CookieOptions, Request, RequestHandler, Response } from "express";
import { parseCookie } from "cookie";
import { parseBody } from "../lib/validate.js";
import { clientIp } from "../middlewares/rate-limit.middleware.js";
import type { User } from "../models/user.model.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "../validators/auth.validator.js";
import type { AuthService, Session } from "../services/auth.service.js";
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_MS } from "../lib/tokens.js";

export const REFRESH_COOKIE = "refresh_token";

const FORGOT_PASSWORD_MESSAGE = "If an account exists for that email, a reset link has been sent.";

// httpOnly: page scripts (and XSS) cannot read it. SameSite=Strict + the
// narrow path: the browser only sends it to /api/auth/* from our own site.
function refreshCookieOptions(isSecure: boolean): CookieOptions {
  return { httpOnly: true, secure: isSecure, sameSite: "strict", path: "/api/auth" };
}

const publicUser = ({ id, name, email, role, createdAt }: User) => ({ id, name, email, role, createdAt });

export function createAuthController(service: AuthService, options: { secureCookies: boolean }) {
  const cookieOptions = refreshCookieOptions(options.secureCookies);

  const sendSession = (res: Response, status: number, session: Session) => {
    res.cookie(REFRESH_COOKIE, session.refreshToken, { ...cookieOptions, maxAge: REFRESH_TOKEN_TTL_MS });
    res.status(status).json({
      user: publicUser(session.user),
      token: session.accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });
  };

  const readRefreshCookie = (req: Request): string | undefined =>
    parseCookie(req.headers.cookie ?? "")[REFRESH_COOKIE];

  const register: RequestHandler = async (req, res) => {
    const input = parseBody(registerSchema, req.body);
    sendSession(res, 201, await service.register(input, clientIp(req)));
  };

  const login: RequestHandler = async (req, res) => {
    const input = parseBody(loginSchema, req.body);
    sendSession(res, 200, await service.login(input, clientIp(req)));
  };

  const refresh: RequestHandler = async (req, res) => {
    try {
      sendSession(res, 200, await service.refresh(readRefreshCookie(req)));
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, cookieOptions);
      throw err;
    }
  };

  const logout: RequestHandler = async (req, res) => {
    await service.logout(readRefreshCookie(req));
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
    res.status(204).end();
  };

  const forgotPassword: RequestHandler = async (req, res) => {
    const { email } = parseBody(forgotPasswordSchema, req.body);
    await service.forgotPassword(email);
    res.status(202).json({ message: FORGOT_PASSWORD_MESSAGE });
  };

  const resetPassword: RequestHandler = async (req, res) => {
    const { token, password } = parseBody(resetPasswordSchema, req.body);
    await service.resetPassword(token, password);
    res.status(200).json({ message: "Password updated. Please log in with your new password." });
  };

  const me: RequestHandler = (req, res) => {
    res.status(200).json({ user: publicUser(req.user!) });
  };

  return { register, login, refresh, logout, forgotPassword, resetPassword, me };
}
