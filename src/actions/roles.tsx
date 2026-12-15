"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/db";
import { permissionsList, roleData, rolePermissions, studentClubMembership, studentRoleAssignment } from "@/db/schema";
import { assertClubAccess } from "@/lib/auth/guards";
import { PERMISSIONS, isPermissionKey, type PermissionKey } from "@/lib/clubPermissions";

// The club's Exec And Roles page. Staff (or an exec whose role has Manage Exec And Roles) build
// roles with permissions and give them to members. A student with a role is a club exec.

export type ClubRole = {
  /** Zero or negative for a role that is not saved yet. */
  roleId: number;
  roleName: string;
  permissions: PermissionKey[];
  /** Members with this role. Each member has at most one role. */
  studentIds: number[];
};

export type SaveRolesResult = { success: true; roles: ClubRole[] } | { success: false; error: string };

const MAX_ROLE_NAME = 60;

// permissions_list holds one row per permission key; make sure every key in the catalog is there.
async function ensurePermissions() {
  await db
    .insert(permissionsList)
    .values(PERMISSIONS.map((p) => ({ permissionKey: p.key, description: p.name, permissionCategory: p.area })))
    .onConflictDoNothing();
}

async function permissionIds(): Promise<Map<PermissionKey, number>> {
  await ensurePermissions();
  const rows = await db.select({ id: permissionsList.permissionId, key: permissionsList.permissionKey }).from(permissionsList);
  return new Map(rows.filter((r) => isPermissionKey(r.key)).map((r) => [r.key as PermissionKey, r.id]));
}

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

export const getClubRoles = async (clubId: number): Promise<ClubRole[]> => {
  await assertClubAccess(clubId, { section: "roles" });

  const [roles, perms, holders] = await Promise.all([
    db.select({ roleId: roleData.roleId, roleName: roleData.roleName }).from(roleData).where(eq(roleData.clubId, clubId)).orderBy(roleData.roleId),
    db
      .select({ roleId: rolePermissions.roleId, key: permissionsList.permissionKey })
      .from(rolePermissions)
      .innerJoin(roleData, eq(roleData.roleId, rolePermissions.roleId))
      .innerJoin(permissionsList, eq(permissionsList.permissionId, rolePermissions.permissionId))
      .where(eq(roleData.clubId, clubId)),
    db
      .select({ roleId: studentRoleAssignment.roleId, studentId: studentRoleAssignment.studentId })
      .from(studentRoleAssignment)
      .where(eq(studentRoleAssignment.clubId, clubId)),
  ]);

  return roles.map((r) => ({
    roleId: r.roleId,
    roleName: r.roleName ?? "",
    permissions: perms.filter((p) => p.roleId === r.roleId).map((p) => p.key).filter(isPermissionKey),
    studentIds: holders.filter((h) => h.roleId === r.roleId && h.studentId !== null).map((h) => h.studentId!),
  }));
};

//--------------------------------------------------------------------------------------//
//                                         Save                                         //
//--------------------------------------------------------------------------------------//

/**
 * Saves every role for a club in one go: names, permissions and who has each role. Members who
 * gain a role become club execs; members who lose their role stop being execs.
 * A club exec saving (Manage Exec And Roles) can only give out permissions they have themselves.
 */
export const saveClubRoles = async (clubId: number, roles: ClubRole[], deletedIds: number[]): Promise<SaveRolesResult> => {
  const { access, permissions: mine } = await assertClubAccess(clubId, { section: "roles", permission: "manage_roles" });

  const cleaned = roles.map((r) => ({
    roleId: Number(r.roleId),
    roleName: String(r.roleName ?? "").trim().replace(/\s+/g, " "),
    permissions: [...new Set((r.permissions ?? []).filter(isPermissionKey))],
    studentIds: [...new Set((r.studentIds ?? []).map(Number).filter(Number.isInteger))],
  }));

  // Names
  const names = new Set<string>();
  for (const r of cleaned) {
    if (!r.roleName) return { success: false, error: "Every role needs a name." };
    if (r.roleName.length > MAX_ROLE_NAME) return { success: false, error: `Role names can be up to ${MAX_ROLE_NAME} characters.` };
    const key = r.roleName.toLowerCase();
    if (names.has(key)) return { success: false, error: `There is more than one role named ${r.roleName}.` };
    names.add(key);
  }

  // Club execs can't hand out more than they have
  if (access === "Student") {
    const extra = cleaned.flatMap((r) => r.permissions).find((p) => !mine.includes(p));
    if (extra) {
      const name = PERMISSIONS.find((p) => p.key === extra)?.name ?? extra;
      return { success: false, error: `You can't give out "${name}" because your own role doesn't have it.` };
    }
  }

  const [owned, members, holders, ids] = await Promise.all([
    db.select({ roleId: roleData.roleId }).from(roleData).where(eq(roleData.clubId, clubId)),
    db
      .select({
        studentId: studentClubMembership.studentId,
        isActive: sql<boolean>`coalesce(${studentClubMembership.membership_status}, true)`,
      })
      .from(studentClubMembership)
      .where(eq(studentClubMembership.clubId, clubId)),
    db
      .select({ studentId: studentRoleAssignment.studentId, roleId: studentRoleAssignment.roleId })
      .from(studentRoleAssignment)
      .where(eq(studentRoleAssignment.clubId, clubId)),
    permissionIds(),
  ]);
  const ownedIds = new Set(owned.map((r) => r.roleId));
  const activeIds = new Set(members.filter((m) => m.isActive).map((m) => m.studentId));
  const inactiveIds = new Set(members.filter((m) => !m.isActive).map((m) => m.studentId));
  // A member deactivated after getting a role keeps it (it gives no access while they are
  // inactive, and comes back if they are reactivated), so saving other roles still works.
  const keptRole = new Set(holders.map((h) => `${h.studentId}:${h.roleId}`));

  if (cleaned.some((r) => r.roleId > 0 && !ownedIds.has(r.roleId))) {
    return { success: false, error: "A role was removed by someone else. Reload the page and try again." };
  }
  const seen = new Set<number>();
  for (const r of cleaned) {
    for (const id of r.studentIds) {
      const keepsInactive = inactiveIds.has(id) && keptRole.has(`${id}:${r.roleId}`);
      if (!activeIds.has(id) && !keepsInactive) {
        return { success: false, error: `Student ${id} isn't an active member of this club.` };
      }
      if (seen.has(id)) return { success: false, error: `Student ${id} has more than one role. Each member can have one.` };
      seen.add(id);
    }
  }
  const toDelete = [...new Set(deletedIds.map(Number))].filter((id) => ownedIds.has(id));

  // New roles need ids first
  const saved: typeof cleaned = [];
  for (const r of cleaned) {
    if (r.roleId > 0) {
      saved.push(r);
    } else {
      const [row] = await db.insert(roleData).values({ clubId, roleName: r.roleName }).returning({ roleId: roleData.roleId });
      saved.push({ ...r, roleId: row.roleId });
    }
  }
  const allRoleIds = [...saved.map((r) => r.roleId), ...toDelete];

  // Rewrite permissions and holders for the club's roles
  await db.batch([
    db.delete(rolePermissions).where(inArray(rolePermissions.roleId, allRoleIds.length ? allRoleIds : [-1])),
    db.delete(studentRoleAssignment).where(eq(studentRoleAssignment.clubId, clubId)),
    ...saved.map((r) =>
      db.update(roleData).set({ roleName: r.roleName }).where(and(eq(roleData.clubId, clubId), eq(roleData.roleId, r.roleId))),
    ),
  ]);
  if (toDelete.length > 0) {
    await db.delete(roleData).where(and(eq(roleData.clubId, clubId), inArray(roleData.roleId, toDelete)));
  }

  const permRows = saved.flatMap((r) => r.permissions.map((key) => ({ roleId: r.roleId, permissionId: ids.get(key)! })));
  const holderRows = saved.flatMap((r) => r.studentIds.map((studentId) => ({ clubId, studentId, roleId: r.roleId })));
  if (permRows.length > 0) await db.insert(rolePermissions).values(permRows);
  if (holderRows.length > 0) await db.insert(studentRoleAssignment).values(holderRows);

  // Exec status follows having a role
  const execIds = [...seen];
  await db
    .update(studentClubMembership)
    .set({
      is_exec: execIds.length
        ? sql`coalesce(${studentClubMembership.studentId} in (${sql.join(execIds.map((id) => sql`${id}`), sql`, `)}), false)`
        : false,
    })
    .where(eq(studentClubMembership.clubId, clubId));

  refresh();
  return { success: true, roles: await getClubRoles(clubId) };
};
