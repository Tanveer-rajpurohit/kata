"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field } from "./auth/field";
import { useToast } from "./toast";

/** Static phase: name edits are local. The API has no profile update endpoint yet. */
export function ProfileForm({ name: initialName, email }: { name: string; email: string }) {
  const notify = useToast();
  const [name, setName] = useState(initialName);
  const isDirty = name.trim() !== initialName && name.trim().length > 0;

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        notify("Profile saved");
      }}
    >
      <Field label="Name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
      <Field label="Email" name="email" type="email" value={email} readOnly hint="Need to change it? Contact us." />
      <div className="flex gap-2">
        <button type="submit" disabled={!isDirty} className="btn btn-primary">Save changes</button>
        {isDirty && (
          <button type="button" onClick={() => setName(initialName)} className="btn btn-secondary">Discard</button>
        )}
      </div>
    </form>
  );
}

/** POST /api/auth/forgot-password once wired; it answers the same either way, so no account probing. */
export function ResetPasswordButton() {
  const notify = useToast();
  const [isSent, setIsSent] = useState(false);
  return (
    <button
      type="button"
      disabled={isSent}
      onClick={() => {
        setIsSent(true);
        notify("Reset link sent. Check your inbox.");
      }}
      className="btn btn-secondary"
    >
      {isSent ? "Link sent" : "Send reset link"}
    </button>
  );
}

export function LogOutButton() {
  const router = useRouter();
  return (
    <button type="button" onClick={() => router.push("/login")} className="btn btn-secondary">
      Log out
    </button>
  );
}
