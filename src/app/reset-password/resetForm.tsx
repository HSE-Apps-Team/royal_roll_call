"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { resetPassword } from "@/actions/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/passwordRules";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="auth-button auth-button-primary" disabled={pending}>
      {pending ? "Saving…" : "Save Password"}
    </button>
  );
}

export default function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPassword, undefined);

  if (state?.message) {
    return (
      <>
        <div className="auth-alert auth-alert-info mb-3">{state.message}</div>
        <Link href="/login" className="auth-button auth-button-primary text-decoration-none">
          Go To Sign In
        </Link>
      </>
    );
  }

  return (
    <form action={action} className="auth-form">
      <input type="hidden" name="token" value={token} />
      <div className="auth-field">
        <label htmlFor="password">New Password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
        <span className="auth-field-hint">At least {MIN_PASSWORD_LENGTH} characters, with a letter and a number.</span>
      </div>
      <div className="auth-field">
        <label htmlFor="confirm">Confirm Password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
      {state?.error && <div className="auth-alert auth-alert-error">{state.error}</div>}
      <SubmitButton />
    </form>
  );
}
