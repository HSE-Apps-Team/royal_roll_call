// Role-based visibility for the Club Executive Panel side nav and sections.
// Staff (assigned sponsor) and Admin see every section. A Student (club exec)
// only sees the sections a staff sponsor has opened to execs.

/** Same values as ClubAccess in lib/auth/currentUser: how someone sees a club's panel. */
export type ClubRole = "Staff" | "Student" | "Admin";

export type ClubSection = "overview" | "config" | "members" | "groups" | "lookup" | "events";

const STUDENT_SECTIONS: ClubSection[] = ["overview", "events"];

export function canSee(section: ClubSection, role: ClubRole): boolean {
  if (role === "Staff" || role === "Admin") return true;
  return STUDENT_SECTIONS.includes(section);
}
