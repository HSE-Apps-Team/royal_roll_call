// What a club exec role can be allowed to do. Staff sponsors (and admins) build roles on the
// club's Exec And Roles page and give them to members; a student with a role is a club exec and
// sees only the parts of the club panel their role allows. Overview is open to every exec.
//
// Only permissions someone would really give on their own: there's no "View Events", since
// anyone who takes attendance sees the events anyway.
//
// Each area lists its permissions from least to most, and each includes the ones before it
// (Events: Take Attendance, then Manage Events). The role editor keeps them in step, and
// normalizePermissions does the same on save. An area with one permission shows its switch
// right on the area's row.
//
// The keys are stored in permissions_list (seeded by ensurePermissions in src/actions/roles.tsx).
// An old key still in the table (view_events) is ignored.

export type PermissionKey =
  | "edit_config"
  | "manage_members"
  | "manage_groups"
  | "take_attendance"
  | "manage_events"
  | "view_students"
  | "manage_roles";

export type PermissionArea = "Club Config" | "Members" | "Member Groups" | "Events" | "Student Lookup" | "Exec And Roles";

export type PermissionDef = { key: PermissionKey; area: PermissionArea; name: string; description: string };

export const PERMISSIONS: PermissionDef[] = [
  { key: "edit_config", area: "Club Config", name: "Edit Club Config", description: "Change the club's name and logo." },
  { key: "manage_members", area: "Members", name: "Manage Members", description: "Add and remove members and set them active or inactive." },
  { key: "manage_groups", area: "Member Groups", name: "Manage Member Groups", description: "Create groups and assign members to them." },
  { key: "take_attendance", area: "Events", name: "Take Attendance", description: "See events, scan IDs and mark members present, late, excused or absent." },
  { key: "manage_events", area: "Events", name: "Manage Events", description: "Also create, edit and delete events." },
  { key: "view_students", area: "Student Lookup", name: "Look Up Students", description: "Search members and see their attendance in this club." },
  { key: "manage_roles", area: "Exec And Roles", name: "Manage Exec And Roles", description: "Create roles and give them to members. They can only give out permissions they have." },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSIONS.map((p) => p.key);

export const PERMISSION_AREAS: PermissionArea[] = [...new Set(PERMISSIONS.map((p) => p.area))];

export const permissionsInArea = (area: PermissionArea) => PERMISSIONS.filter((p) => p.area === area);

export const permissionName = (key: PermissionKey) => PERMISSIONS.find((p) => p.key === key)?.name ?? key;

export const isPermissionKey = (key: unknown): key is PermissionKey =>
  typeof key === "string" && (ALL_PERMISSION_KEYS as string[]).includes(key);

/**
 * Within each area, a permission brings the ones before it along (Manage Events gives Take
 * Attendance). Returns the keys in catalog order, without duplicates or unknown keys.
 */
export function normalizePermissions(keys: readonly unknown[]): PermissionKey[] {
  const on = new Set(keys.filter(isPermissionKey));
  for (const area of PERMISSION_AREAS) {
    const ps = permissionsInArea(area);
    const top = ps.findLastIndex((p) => on.has(p.key));
    ps.slice(0, top + 1).forEach((p) => on.add(p.key));
  }
  return ALL_PERMISSION_KEYS.filter((k) => on.has(k));
}
