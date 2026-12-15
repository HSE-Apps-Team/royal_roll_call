import Link from "next/link";
import { isDevMode } from "@/lib/auth/domains";

// DEV_MODE=true only (like Royal Rumble's): links to each area, which act as a fixed person
// (src/lib/auth/devAccounts.ts). Renders nothing otherwise.
//
// The links never prefetch: a request to /student, /staff or /admin switches the dev-role cookie
// in src/proxy.ts, and the proxy can't tell a prefetch from a visit. A prefetch would quietly
// make club panels act as someone else (an admin's panel 404s once a /student prefetch lands).
export default function DevNav() {
  if (!isDevMode()) return null;
  return (
    <nav className="dev-nav" aria-label="Dev mode">
      <span className="dev-nav-label">Dev</span>
      <Link href="/">Home</Link>
      <Link href="/student" prefetch={false}>Student</Link>
      <Link href="/staff" prefetch={false}>Staff</Link>
      <Link href="/admin" prefetch={false}>Admin</Link>
    </nav>
  );
}
