"use client";

import Link from "next/link";
import { useState } from "react";
import { Field } from "./field";

// Demo only: nothing is sent anywhere. The delay lets the loading state be seen.
const DEMO_DELAY_MS = 900;
const MIN_PASSWORD_LENGTH = 8;

type Phase = "idle" | "submitting" | "done";
type AccountType = "member" | "admin";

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

/**
 * Member or admin. A segmented control (radio group), not a separate page, so the
 * form keeps what was typed when switching. Admins get their own area after sign-in.
 */
function AccountTypeSwitch({ value, onChange }: { value: AccountType; onChange: (v: AccountType) => void }) {
  const options: [AccountType, string][] = [["member", "Member"], ["admin", "Admin"]];
  return (
    <fieldset className="grid grid-cols-2 gap-1 rounded-md bg-surface p-1">
      <legend className="sr-only">Account type</legend>
      {options.map(([v, label]) => (
        <label
          key={v}
          className="flex min-h-10 cursor-pointer items-center justify-center rounded-sm text-sm font-semibold text-text-muted transition-colors duration-150 has-[:checked]:bg-paper has-[:checked]:text-text has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-jet"
        >
          <input type="radio" name="accountType" value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
          {label}
        </label>
      ))}
    </fieldset>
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
  const [accountType, setAccountType] = useState<AccountType>("member");
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run();
      }}
    >
      <AccountTypeSwitch value={accountType} onChange={setAccountType} />
      <Field label="Email" type="email" name="email" autoComplete="email" inputMode="email" placeholder={accountType === "admin" ? "you@yourvenue.com" : "you@example.com"} required />
      <Field label="Password" type="password" name="password" autoComplete="current-password" required />
      <SubmitButton phase={phase} label={accountType === "admin" ? "Log in as admin" : "Log in"} />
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
  const [accountType, setAccountType] = useState<AccountType>("member");
  const [passwordError, setPasswordError] = useState<string>();
  const [inviteError, setInviteError] = useState<string>();
  const isAdmin = accountType === "admin";

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const password = String(form.get("password") ?? "");
        const invite = String(form.get("inviteCode") ?? "").trim();
        const nextPasswordError = password.length < MIN_PASSWORD_LENGTH ? `Password must be at least ${MIN_PASSWORD_LENGTH} characters` : undefined;
        const nextInviteError = isAdmin && !invite ? "Enter the invite code from your organiser" : undefined;
        setPasswordError(nextPasswordError);
        setInviteError(nextInviteError);
        if (nextPasswordError || nextInviteError) return;
        run();
      }}
    >
      <AccountTypeSwitch value={accountType} onChange={setAccountType} />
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
      {isAdmin && (
        <>
          <Field label="Organisation" name="organisation" autoComplete="organization" placeholder="Venue or promoter name" required />
          <Field
            label="Invite code"
            name="inviteCode"
            autoComplete="off"
            hint="Admin accounts need an invite from an existing admin."
            error={inviteError}
            required
          />
        </>
      )}
      <SubmitButton phase={phase} label={isAdmin ? "Request admin account" : "Create account"} />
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
