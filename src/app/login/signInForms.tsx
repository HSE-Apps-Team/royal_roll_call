"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { signInAsDev, signInWithMicrosoft, signInWithPassword } from "@/actions/auth";

type SignInFormsProps = {
  next: string;
  devMode: boolean;
  /** An error from the Microsoft round trip (?error=…). */
  error?: string;
};

function SubmitButton({ className, children }: { className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`auth-button ${className}`} disabled={pending}>
      {pending ? "Signing in…" : children}
    </button>
  );
}

export default function SignInForms({ next, devMode, error }: SignInFormsProps) {
  const [passwordState, passwordAction] = useActionState(signInWithPassword, undefined);
  const [devState, devAction] = useActionState(signInAsDev, undefined);

  return (
    <>
      <p className="auth-eyebrow">Hamilton Southeastern</p>
      <h1 className="auth-title">Sign in to Royal Roll Call</h1>
      <p className="auth-subtitle">Take attendance, manage rosters and see your club events.</p>

      {error && <div className="auth-alert auth-alert-error mb-3">{error}</div>}

      <p className="auth-section-label">HSE staff and students</p>
      {devMode ? (
        <form action={devAction} className="auth-form">
          <div className="auth-alert auth-alert-dev">
            <strong>Dev mode:</strong> Microsoft sign-in is off. Sign in as any @hse.k12.in.us, @hsestudents.org or
            existing external staff email.
          </div>
          <input type="hidden" name="next" value={next} />
          <div className="auth-field">
            <label htmlFor="dev-email">Email</label>
            <input id="dev-email" name="email" type="email" placeholder="name@hse.k12.in.us" required />
          </div>
          {devState?.error && <div className="auth-alert auth-alert-error">{devState.error}</div>}
          <SubmitButton className="auth-button-primary">Dev Sign In</SubmitButton>
        </form>
      ) : (
        <form action={signInWithMicrosoft}>
          <input type="hidden" name="next" value={next} />
          <SubmitButton className="auth-button-microsoft">
            <span className="auth-ms-logo" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </span>
            Sign in with Microsoft
          </SubmitButton>
        </form>
      )}

      <div className="auth-divider">or</div>

      <p className="auth-section-label">Coaches and other staff</p>
      <form action={passwordAction} className="auth-form">
        <input type="hidden" name="next" value={next} />
        <div className="auth-field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="auth-field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <div className="auth-link-row">
          <Link href="/forgot-password" className="auth-link">
            Forgot password?
          </Link>
        </div>
        {passwordState?.error && <div className="auth-alert auth-alert-error">{passwordState.error}</div>}
        <SubmitButton className="auth-button-primary">Sign In</SubmitButton>
      </form>

      <p className="auth-footer">Don&apos;t have an account? Ask your club&apos;s HSE staff sponsor to add you.</p>
    </>
  );
}
