// DEV_MODE=true (like Royal Rumble): sign-in is off and the URL decides who you are.
//   /student  Nithik Sajja (a real hse-ssot student)
//   /staff    Iroh Bennett (HSE staff)
//   /admin    Toph Beifong (counts as a school admin in dev mode)
//   /club/... whoever you were last (DEV_ROLE_COOKIE, Toph if none yet). So /student, then Open
//             Exec Panel, shows the panel as Nithik with only his exec role's permissions.
// The same people Royals Outreach tests as. src/proxy.ts works out the role and passes it in
// DEV_ROLE_HEADER; getCurrentUser (currentUser.ts) picks the account from it. DevNav links the areas.

export type DevRole = "student" | "staff" | "admin";

export const DEV_ACCOUNTS: Record<DevRole, { email: string; fName: string; lName: string }> = {
  student: { email: "sajjanit000@hsestudents.org", fName: "Nithik", lName: "Sajja" },
  staff: { email: "ibennett@hse.k12.in.us", fName: "Iroh", lName: "Bennett" },
  admin: { email: "tbeifong@hse.k12.in.us", fName: "Toph", lName: "Beifong" },
};

/** Request header the proxy sets to the dev role for this request, in dev mode only. */
export const DEV_ROLE_HEADER = "x-dev-role";
/** The last of /student, /staff or /admin visited, which club panels act as. */
export const DEV_ROLE_COOKIE = "dev-role";

export const isDevRole = (value: unknown): value is DevRole => value === "student" || value === "staff" || value === "admin";

/** The role a path belongs to ("club" for club panels), or null outside the app's areas. */
export function devAreaForPath(pathname: string): DevRole | "club" | null {
  const under = (area: string) => pathname === area || pathname.startsWith(`${area}/`);
  if (under("/student")) return "student";
  if (under("/staff")) return "staff";
  if (under("/admin")) return "admin";
  if (under("/club")) return "club";
  return null;
}
