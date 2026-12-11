"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { requestPasswordReset } from "@/actions/auth";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="auth-button auth-button-primary" disabled={pending}>
      {pending ? "Sending…" : "Send Reset Link"}
    </button>
  );
}

export default function ForgotForm() {
  const [state, action] = useActionState(requestPasswordReset, undefined);

  return (
    <>
      {state?.message ? (
        <div className="auth-alert auth-alert-info mb-3">{state.message}</div>
      ) : (
        <form action={action} className="auth-form">
          <div className="auth-field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          {state?.error && <div className="auth-alert auth-alert-error">{state.error}</div>}
          <SubmitButton />
        </form>
      )}
      <p className="auth-footer">
        <Link href="/login" className="auth-link">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
