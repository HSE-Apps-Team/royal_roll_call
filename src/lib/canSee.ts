import type { PermissionKey } from "./clubPermissions";

// Which Club Executive Panel sections someone sees. Staff (assigned sponsors) and admins see every
// section. A Student (club exec) sees Overview plus the sections their exec role allows: any
// permission in a section's area opens it (finer checks, like taking attendance, are made by the
// actions themselves).

/** Same values as ClubAccess in lib/auth/currentUser: how someone sees a club's panel. */
export type ClubRole = "Staff" | "Student" | "Admin";

export type ClubSection = "overview" | "config" | "members" | "groups" | "lookup" | "events" | "roles";

/** The permissions that open each section to a club exec (empty: every exec sees it). */
export const SECTION_PERMISSIONS: Record<ClubSection, PermissionKey[]> = {
  overview: [],
  config: ["edit_config"],
  members: ["manage_members"],
  groups: ["manage_groups"],
  events: ["view_events", "take_attendance", "manage_events"],
  lookup: ["view_students"],
  roles: ["manage_roles"],
};

/** Whether this role (with these exec permissions, for a Student) may do something that needs `permission`. */
export function hasPermission(role: ClubRole, permissions: readonly PermissionKey[], permission: PermissionKey): boolean {
  return role === "Staff" || role === "Admin" || permissions.includes(permission);
}

export function canSee(section: ClubSection, role: ClubRole, permissions: readonly PermissionKey[] = []): boolean {
  if (role === "Staff" || role === "Admin") return true;
  const needed = SECTION_PERMISSIONS[section];
  return needed.length === 0 || needed.some((p) => permissions.includes(p));
}
