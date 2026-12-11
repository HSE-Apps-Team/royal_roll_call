import { Suspense } from "react";
import Link from "next/link";
import AuthShell from "../login/authShell";
import InviteForm from "./inviteForm";
import { getInvite } from "@/actions/auth";

export const metadata = { title: "Create Your Account · Royal Roll Call", robots: { index: false, follow: false } };

type SearchParams = Promise<{ token?: string }>;

export default function InvitePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthShell>
      <Suspense fallback={null}>
        <InvitePanel searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function InvitePanel({ searchParams }: { searchParams: SearchParams }) {
  const { token = "" } = await searchParams;
  const invite = await getInvite(token);

  if (!invite) {
    return (
      <>
        <h1 className="auth-title">Invite Link Not Valid</h1>
        <p className="auth-subtitle">
          This invite has already been used, was withdrawn, or has expired. Ask your club&apos;s staff sponsor to send a
          new one. If you already made an account, just sign in.
        </p>
        <Link href="/login" className="auth-button auth-button-primary text-decoration-none">
          Go To Sign In
        </Link>
      </>
    );
  }

  return (
    <>
      <p className="auth-eyebrow">You&apos;re invited</p>
      <h1 className="auth-title">Create Your Account</h1>
      <p className="auth-subtitle">You&apos;ve been added as staff for:</p>
      <div className="auth-chips">
        {invite.clubNames.map((name) => (
          <span key={name} className="auth-chip">
            {name}
          </span>
        ))}
      </div>
      <InviteForm token={token} email={invite.email} />
    </>
  );
}
