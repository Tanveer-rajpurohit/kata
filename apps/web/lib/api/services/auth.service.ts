import { request, setAccessToken } from "../client";
import type {
  ApiResult,
  ForgotPasswordRequest,
  LoginRequest,
  MeResponse,
  MessageResponse,
  RegisterRequest,
  ResetPasswordRequest,
  SessionResponse,
} from "../types";

/** Session endpoints store the access token on success so later calls are authenticated. */
async function startSession(result: Promise<ApiResult<SessionResponse>>): Promise<ApiResult<SessionResponse>> {
  const res = await result;
  if (res.ok) setAccessToken(res.data.token);
  return res;
}

export const authService = {
  /** POST /api/auth/register (201). */
  register: (input: RegisterRequest) => startSession(request<SessionResponse>("POST", "/api/auth/register", { body: input })),

  /** POST /api/auth/login (200). Wrong email or password both give INVALID_CREDENTIALS. */
  login: (input: LoginRequest) => startSession(request<SessionResponse>("POST", "/api/auth/login", { body: input })),

  /** POST /api/auth/refresh: swaps the refresh cookie for a new access token (and rotates the cookie). */
  refresh: () => startSession(request<SessionResponse>("POST", "/api/auth/refresh")),

  /** POST /api/auth/logout (204): revokes the refresh token; the access token is dropped locally. */
  async logout(): Promise<ApiResult<void>> {
    const res = await request<void>("POST", "/api/auth/logout");
    setAccessToken(null);
    return res;
  },

  /** POST /api/auth/forgot-password (202). Same answer whether or not the email exists. */
  forgotPassword: (input: ForgotPasswordRequest) => request<MessageResponse>("POST", "/api/auth/forgot-password", { body: input }),

  /** POST /api/auth/reset-password (200). Signs the user out everywhere. */
  resetPassword: (input: ResetPasswordRequest) => request<MessageResponse>("POST", "/api/auth/reset-password", { body: input }),

  /** GET /api/auth/me. */
  me: () => request<MeResponse>("GET", "/api/auth/me"),
};
