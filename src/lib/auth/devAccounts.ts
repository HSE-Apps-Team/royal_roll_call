// DEV_MODE=true (like Royal Rumble): sign-in is off and the URL decides who you are.
//   /student  Nithik Sajja (a real hse-ssot student)
//   /staff    Iroh Bennett (HSE staff)
//   /admin    Toph Beifong (counts as a school admin in dev mode)
//   /club/... Toph Beifong too, since admins can open every club's panel
// The same people Royals Outreach tests as. src/proxy.ts passes the path along in DEV_PATH_HEADER
// and getCurrentUser (currentUser.ts) picks the account from it. The DevNav bar links the areas.

export type DevRole = "student" | "staff" | "admin";

export const DEV_ACCOUNTS: Record<DevRole, { email: string; fName: string; lName: string }> = {
  student: { email: "sajjanit000@hsestudents.org", fName: "Nithik", lName: "Sajja" },
  staff: { email: "ibennett@hse.k12.in.us", fName: "Iroh", lName: "Bennett" },
  admin: { email: "tbeifong@hse.k12.in.us", fName: "Toph", lName: "Beifong" },
};

/** Request header the proxy sets to the page's path, in dev mode only. */
export const DEV_PATH_HEADER = "x-dev-path";

/** Who you are at this path in dev mode, or null outside the app's areas. */
export function devRoleForPath(pathname: string): DevRole | null {
  const under = (area: string) => pathname === area || pathname.startsWith(`${area}/`);
  if (under("/student")) return "student";
  if (under("/staff")) return "staff";
  if (under("/admin") || under("/club")) return "admin";
  return null;
}
