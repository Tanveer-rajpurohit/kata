"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useSessionStore } from "../../stores/session-store";
import { useApiMutation } from "../query";
import { authService } from "../services/auth.service";
import type { ForgotPasswordRequest, LoginRequest, RegisterRequest, ResetPasswordRequest, User } from "../types";

// Runs once per tab: guards wait for it instead of bouncing a signed-in user to /login on reload.
function restoreSessionOnce() {
  const { restore, setRestore } = useSessionStore.getState();
  if (restore !== "idle") return;
  setRestore("restoring");
  void authService.refresh().finally(() => setRestore("done"));
}

export type SessionStatus = "loading" | "authenticated" | "anonymous";

export interface SessionState {
  status: SessionStatus;
  user: User | null;
  isAdmin: boolean;
}

/** Current user. The first mount restores the session from the refresh cookie. */
export function useSession(): SessionState {
  const user = useSessionStore((s) => s.user);
  const restore = useSessionStore((s) => s.restore);
  useEffect(restoreSessionOnce, []);
  // A login before the restore answered still counts.
  const status: SessionStatus = user ? "authenticated" : restore === "done" ? "anonymous" : "loading";
  return { status, user, isAdmin: user?.role === "ADMIN" };
}

// A new identity starts with an empty cache: no "my bookings" left from the last user.
const freshStart = (_data: unknown, _input: unknown, client: { clear: () => void }) => client.clear();

export const useLogin = () => useApiMutation((input: LoginRequest) => authService.login(input), { onSuccess: freshStart });
export const useRegister = () => useApiMutation((input: RegisterRequest) => authService.register(input), { onSuccess: freshStart });

// Signed out locally even if the network call fails, so the cache goes either way.
export function useLogout() {
  const client = useQueryClient();
  return useApiMutation<void, void>(async () => {
    const res = await authService.logout();
    client.clear();
    return res;
  });
}

export const useForgotPassword = () => useApiMutation((input: ForgotPasswordRequest) => authService.forgotPassword(input));
export const useResetPassword = () => useApiMutation((input: ResetPasswordRequest) => authService.resetPassword(input));
