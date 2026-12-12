"use client";

import { type ComponentProps, useId, useState } from "react";

// id and aria-describedby are owned by Field (they wire the label, hint and error), so callers cannot pass them.
type InputProps = Omit<ComponentProps<"input">, "id" | "aria-describedby" | "aria-invalid">;

export interface FieldProps extends InputProps {
  label: string;
  hint?: string;
  error?: string;
}

/** Labelled input with hint and inline error. Password fields get a show/hide toggle. */
export function Field({ label, hint, error, type = "text", ...input }: FieldProps) {
  const id = useId();
  const [isRevealed, setIsRevealed] = useState(false);
  const isPassword = type === "password";
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          {...input}
          id={id}
          type={isPassword && isRevealed ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`field w-full ${isPassword ? "pr-14" : ""} ${error ? "border-danger" : ""} ${input.className ?? ""}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setIsRevealed((v) => !v)}
            // "Show"/"Hide", not "Show password": tests and screen readers find the input by the label "Password".
            aria-label={isRevealed ? "Hide" : "Show"}
            aria-controls={id}
            className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-sm text-text-muted transition-colors duration-150 hover:text-text"
          >
            <EyeIcon isOpen={!isRevealed} />
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Open eye = "show password"; slashed eye = "hide password". */
function EyeIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!isOpen && <path d="M4 4l16 16" />}
    </svg>
  );
}
