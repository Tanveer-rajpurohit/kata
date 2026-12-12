"use client";

import Link from "next/link";
import { useState } from "react";
import { Field } from "./field";

// Demo only: nothing is sent anywhere. The delay lets the loading state be seen.
const DEMO_DELAY_MS = 900;
const MIN_PASSWORD_LENGTH = 8;

type Phase = "idle" | "submitting" | "done";

interface DemoSubmit {
  phase: Phase;
  run: () => void;
}

function useDemoSubmit(): DemoSubmit {
  const [phase, setPhase] = useState<Phase>("idle");
  const run = () => {
    setPhase("submitting");
    setTimeout(() => setPhase("done"), DEMO_DELAY_MS);
  };
  return { phase, run };
}

function SubmitButton({ phase, label }: { phase: Phase; label: string }) {
  const isBusy = phase === "submitting";
  return (
    <button type="submit" disabled={isBusy} aria-busy={isBusy} className="btn btn-primary btn-tactile mt-2 w-full">
      {isBusy ? <span className="size-4 animate-spin rounded-full border-2 border-on-action border-t-transparent" aria-hidden /> : null}
      {isBusy ? "One moment" : label}
    </button>
  );
}

function DemoNotice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="animate-ticket-in rounded-sm bg-highlight px-4 py-3 text-sm font-medium text-jet">
      {children}
    </p>
  );
}

export function LoginForm() {
  const { phase, run } = useDemoSubmit();
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run();
      }}
    >
      <Field label="Email" type="email" name="email" autoComplete="email" inputMode="email" placeholder="you@example.com" required />
      <Field label="Password" type="password" name="password" autoComplete="current-password" required />
      <SubmitButton phase={phase} label="Log in" />
      {phase === "done" && <DemoNotice>Demo screen: sign-in is not connected yet.</DemoNotice>}
      <p className="pt-4 text-center text-sm text-text-muted">
        New here?{" "}
        <Link href="/register" className="font-semibold text-text underline underline-offset-4 hover:text-text-muted">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const { phase, run } = useDemoSubmit();
  const [passwordError, setPasswordError] = useState<string>();

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const password = String(new FormData(e.currentTarget).get("password") ?? "");
        if (password.length < MIN_PASSWORD_LENGTH) {
          setPasswordError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
          return;
        }
        setPasswordError(undefined);
        run();
      }}
    >
      <Field label="Name" name="name" autoComplete="name" placeholder="Your name" required />
      <Field label="Email" type="email" name="email" autoComplete="email" inputMode="email" placeholder="you@example.com" required />
      <Field
        label="Password"
        type="password"
        name="password"
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        error={passwordError}
        required
      />
      <SubmitButton phase={phase} label="Create account" />
      {phase === "done" && <DemoNotice>Demo screen: accounts are not created yet.</DemoNotice>}
      <p className="pt-4 text-center text-sm text-text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-text underline underline-offset-4 hover:text-text-muted">
          Log in
        </Link>
      </p>
    </form>
  );
}
