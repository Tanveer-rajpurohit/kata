"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForgotPassword, useLogin, useLogout, useRegister, useResetPassword } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import { fieldError, parseForgotPassword, parseLogin, parseRegister, parseResetPassword } from "../../lib/api/schemas";
import { type FieldError, isFieldErrors, type User } from "../../lib/api/types";
import { Field } from "./field";

type AccountType = "member" | "admin";

/**
 * Only same-site paths: an open redirect would let a link send people anywhere after login.
 * Browsers read "/\evil.com" as "//evil.com", so backslashes and control characters are refused too.
 */
function safeNext(next: string | null, fallback: string): string {
  if (!next || !next.startsWith("/") || [...next].some((ch) => ch === "\\" || ch.charCodeAt(0) < 0x20)) return fallback;
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? url.pathname + url.search + url.hash : fallback;
}

const homeFor = (user: User) => (user.role === "ADMIN" ? "/admin/events" : "/");

function SubmitButton({ isBusy, label }: { isBusy: boolean; label: string }) {
  return (
    <button type="submit" disabled={isBusy} aria-busy={isBusy} className="btn btn-primary btn-tactile mt-2 w-full">
      {isBusy ? <span className="size-4 animate-spin rounded-full border-2 border-on-action border-t-transparent" aria-hidden /> : null}
      {isBusy ? "One moment" : label}
    </button>
  );
}

function FormError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-sm bg-surface px-4 py-3 text-sm font-medium text-danger">
      {message}
    </p>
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

const formValues = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>;
const serverFieldErrors = (details: unknown): FieldError[] => (isFieldErrors(details) ? details : []);

export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const login = useLogin();
  const logout = useLogout();
  const [accountType, setAccountType] = useState<AccountType>("member");
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [formError, setFormError] = useState<string>();

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setFormError(undefined);
        const parsed = parseLogin(formValues(e.currentTarget));
        setErrors(parsed.ok ? [] : parsed.errors);
        if (!parsed.ok) return;
        const res = await login.mutate(parsed.value);
        if (!res.ok) {
          setErrors(serverFieldErrors(res.error.details));
          setFormError(errorMessage(res.error));
          return;
        }
        // The switch is a statement of intent; the role on the account is what counts.
        if (accountType === "admin" && res.data.user.role !== "ADMIN") {
          await logout.mutate();
          setFormError("This account doesn't have admin access. Log in as a member instead.");
          return;
        }
        router.replace(safeNext(next, homeFor(res.data.user)));
      }}
    >
      <AccountTypeSwitch value={accountType} onChange={setAccountType} />
      <Field
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        placeholder={accountType === "admin" ? "you@yourvenue.com" : "you@example.com"}
        error={fieldError(errors, "email")}
        required
      />
      <Field label="Password" type="password" name="password" autoComplete="current-password" error={fieldError(errors, "password")} required />
      <FormError message={formError} />
      <SubmitButton isBusy={login.isPending} label={accountType === "admin" ? "Log in as admin" : "Log in"} />
      <Link href="/forgot-password" className="self-center text-sm font-medium text-text-muted underline-offset-4 hover:text-text hover:underline">
        Forgot your password?
      </Link>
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
  const router = useRouter();
  const next = useSearchParams().get("next");
  const register = useRegister();
  const [accountType, setAccountType] = useState<AccountType>("member");
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [formError, setFormError] = useState<string>();

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setFormError(undefined);
        const parsed = parseRegister(formValues(e.currentTarget));
        setErrors(parsed.ok ? [] : parsed.errors);
        if (!parsed.ok) return;
        const res = await register.mutate(parsed.value);
        if (!res.ok) {
          setErrors(serverFieldErrors(res.error.details));
          setFormError(errorMessage(res.error));
          return;
        }
        router.replace(safeNext(next, "/"));
      }}
    >
      <AccountTypeSwitch value={accountType} onChange={setAccountType} />
      {accountType === "admin" ? (
        // Admins are promoted by an existing admin; self-service admin sign-up would be a privilege escalation.
        <div className="flex flex-col gap-3 rounded-md bg-surface p-6">
          <p className="font-semibold">Admin accounts are set up by your organiser</p>
          <p className="type-meta">
            Create a member account first, then ask an existing admin at your venue to give it admin access. Already an admin?
          </p>
          <Link href="/login" className="btn btn-primary self-start">Log in as admin</Link>
        </div>
      ) : (
        <>
          <Field label="Name" name="name" autoComplete="name" placeholder="Your name" error={fieldError(errors, "name")} required />
          <Field
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            error={fieldError(errors, "email")}
            required
          />
          <Field
            label="Password"
            type="password"
            name="password"
            autoComplete="new-password"
            hint="At least 8 characters"
            error={fieldError(errors, "password")}
            required
          />
          <FormError message={formError} />
          <SubmitButton isBusy={register.isPending} label="Create account" />
        </>
      )}
      <p className="pt-4 text-center text-sm text-text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-text underline underline-offset-4 hover:text-text-muted">
          Log in
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const forgot = useForgotPassword();
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [sentTo, setSentTo] = useState<string>();
  const [formError, setFormError] = useState<string>();

  if (sentTo) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <p className="rounded-sm bg-highlight px-4 py-3 font-medium text-jet">
          If {sentTo} has an account, a reset link is on its way. It works for one hour.
        </p>
        <Link href="/login" className="btn btn-secondary">Back to log in</Link>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setFormError(undefined);
        const parsed = parseForgotPassword(formValues(e.currentTarget));
        setErrors(parsed.ok ? [] : parsed.errors);
        if (!parsed.ok) return;
        const res = await forgot.mutate(parsed.value);
        if (res.ok) setSentTo(parsed.value.email);
        else setFormError(errorMessage(res.error));
      }}
    >
      <Field label="Email" type="email" name="email" autoComplete="email" inputMode="email" error={fieldError(errors, "email")} required />
      <FormError message={formError} />
      <SubmitButton isBusy={forgot.isPending} label="Send reset link" />
      <Link href="/login" className="self-center text-sm font-medium text-text-muted underline-offset-4 hover:text-text hover:underline">
        Back to log in
      </Link>
    </form>
  );
}

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const reset = useResetPassword();
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [isDone, setIsDone] = useState(false);
  const [formError, setFormError] = useState<string>();

  if (isDone) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <p className="rounded-sm bg-highlight px-4 py-3 font-medium text-jet">Password updated. You&apos;re signed out everywhere; log in with the new one.</p>
        <Link href="/login" className="btn btn-primary">Log in</Link>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setFormError(undefined);
        const parsed = parseResetPassword({ token, password: formValues(e.currentTarget).password });
        setErrors(parsed.ok ? [] : parsed.errors);
        if (!parsed.ok) {
          setFormError(fieldError(parsed.errors, "token"));
          return;
        }
        const res = await reset.mutate(parsed.value);
        if (res.ok) setIsDone(true);
        else setFormError(errorMessage(res.error));
      }}
    >
      <Field
        label="New password"
        type="password"
        name="password"
        autoComplete="new-password"
        hint="At least 8 characters"
        error={fieldError(errors, "password")}
        required
      />
      <FormError message={formError} />
      <SubmitButton isBusy={reset.isPending} label="Set new password" />
      <Link href="/forgot-password" className="self-center text-sm font-medium text-text-muted underline-offset-4 hover:text-text hover:underline">
        Need a new link?
      </Link>
    </form>
  );
}
