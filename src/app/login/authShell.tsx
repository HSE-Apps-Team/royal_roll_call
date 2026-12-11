import Image from "next/image";
import Link from "next/link";
import logo from "@/app/assets/logo.png";
import "@/app/css/auth.css";

// The frame around the sign-in, invite and password pages.
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-page">
      <aside className="auth-brand">
        <Link href="/" aria-label="Royal Roll Call home">
          <Image src={logo} alt="Royal Roll Call" className="auth-brand-logo" priority />
        </Link>
        <p className="auth-brand-tagline">
          Club rosters and event attendance for Hamilton Southeastern clubs, teams and activities.
        </p>
      </aside>
      <main className="auth-panel">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
