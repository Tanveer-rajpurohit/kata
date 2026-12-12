import { create } from "zustand";
import type { User } from "../api/types";

/**
 * Who is signed in. Memory only (no persist middleware): the access token must
 * not reach localStorage, where any XSS could read it. A reload restores the
 * session from the httpOnly refresh cookie instead.
 */
export type RestoreState = "idle" | "restoring" | "done";

interface SessionStore {
  token: string | null;
  user: User | null;
  restore: RestoreState;
  setSession: (session: { token: string; user: User } | null) => void;
  setRestore: (restore: RestoreState) => void;
}

export const useSessionStore = create<SessionStore>()((set) => ({
  token: null,
  user: null,
  restore: "idle",
  setSession: (session) => set({ token: session?.token ?? null, user: session?.user ?? null }),
  setRestore: (restore) => set({ restore }),
}));
