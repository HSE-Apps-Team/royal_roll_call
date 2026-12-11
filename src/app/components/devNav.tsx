import Link from "next/link";
import { isDevMode } from "@/lib/auth/domains";

// DEV_MODE=true only (like Royal Rumble's): links to each area, which act as a fixed person
// (src/lib/auth/devAccounts.ts). Renders nothing otherwise.
export default function DevNav() {
  if (!isDevMode()) return null;
  return (
    <nav className="dev-nav" aria-label="Dev mode">
      <span className="dev-nav-label">Dev</span>
      <Link href="/">Home</Link>
      <Link href="/student">Student</Link>
      <Link href="/staff">Staff</Link>
      <Link href="/admin/clubs">Admin</Link>
    </nav>
  );
}
