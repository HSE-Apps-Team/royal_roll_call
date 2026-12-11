import { Suspense } from "react";
import Link from "next/link";
import AuthShell from "../login/authShell";
import ResetForm from "./resetForm";
import { isResetTokenValid } from "@/actions/auth";

export const metadata = { title: "Reset Password · Royal Roll Call", robots: { index: false, follow: false } };

type SearchParams = Promise<{ token?: string }>;

export default function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthShell>
      <Suspense fallback={null}>
        <ResetPanel searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function ResetPanel({ searchParams }: { searchParams: SearchParams }) {
  const { token = "" } = await searchParams;

  if (!(await isResetTokenValid(token))) {
    return (
      <>
        <h1 className="auth-title">Reset Link Not Valid</h1>
        <p className="auth-subtitle">This link has already been used or has expired. Reset links last one hour.</p>
        <Link href="/forgot-password" className="auth-button auth-button-primary text-decoration-none">
          Send A New Link
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="auth-title">Choose A New Password</h1>
      <p className="auth-subtitle">You&apos;ll be signed in once it&apos;s saved.</p>
      <ResetForm token={token} />
    </>
  );
}
