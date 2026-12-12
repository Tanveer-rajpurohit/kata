"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

const TOAST_MS = 3200;

type Notify = (message: string) => void;
const ToastContext = createContext<Notify | null>(null);

/** One polite status line at the bottom of the screen ("Booked 2 tickets"). */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const notify = useCallback<Notify>((next) => {
    clearTimeout(timer.current);
    setMessage(next);
    timer.current = setTimeout(() => setMessage(null), TOAST_MS);
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-6 lg:bottom-8">
        <p role="status" aria-live="polite" className={message ? "animate-ticket-in rounded-md bg-jet px-4 py-3 text-sm font-semibold text-paper" : "sr-only"}>
          {message}
        </p>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): Notify {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error("useToast must be used inside <ToastProvider>");
  return notify;
}
