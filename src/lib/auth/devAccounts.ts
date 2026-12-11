// DEV_MODE=true only: fixed accounts so typing /student, /staff or /admin in the address bar
// signs you in as that role (src/proxy.ts sends you through /api/dev-login).
//
//   staff    dev.staff@hse.k12.in.us, an ordinary HSE staff member (asked for a staff ID the first
//            time they join a club, like anyone else)
//   admin    dev.admin@hse.k12.in.us, treated as being on the school admin list in dev mode only
//   student  DEV_STUDENT_ID (Nithik Sajja, the same dev student Royals Outreach uses), a real
//            hse-ssot student, so staff can add them to clubs and give them exec roles.
//            DEV_STUDENT_EMAIL in .env picks someone else; if neither is an active student, a
//            student who is in a club is used
//
// Kept free of server-only imports: the proxy uses the emails and areas.

export type DevRole = "student" | "staff" | "admin";

export const DEV_STAFF_EMAIL = "dev.staff@hse.k12.in.us";
export const DEV_ADMIN_EMAIL = "dev.admin@hse.k12.in.us";
/** Royals Outreach's dev student (its CURRENT_STUDENT_ID), so both apps test as the same student. */
export const DEV_STUDENT_ID = 271914;

export const DEV_NAMES: Record<Exclude<DevRole, "student">, { fName: string; lName: string }> = {
  staff: { fName: "Dev", lName: "Staff" },
  admin: { fName: "Dev", lName: "Admin" },
};

export const isDevRole = (value: unknown): value is DevRole =>
  value === "student" || value === "staff" || value === "admin";

/** The dev role an app area needs, or null for paths that aren't /student, /staff or /admin. */
export function devRoleForPath(pathname: string): DevRole | null {
  for (const role of ["student", "staff", "admin"] as const) {
    if (pathname === `/${role}` || pathname.startsWith(`/${role}/`)) return role;
  }
  return null;
}
