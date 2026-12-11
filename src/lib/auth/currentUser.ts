import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { and, eq, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import {
  clubData,
  clubStaffAssignment,
  permissionsList,
  roleData,
  rolePermissions,
  studentClubMembership,
  studentRoleAssignment,
} from "@/db/schema";
import { ALL_PERMISSION_KEYS, isPermissionKey, type PermissionKey } from "@/lib/clubPermissions";
import { findSchoolAdminByEmail, findStudentsByEmails } from "@/lib/ssot";
import { DEV_ACCOUNTS, DEV_ROLE_HEADER, isDevRole } from "./devAccounts";
import { isDevMode, isStaffEmail, isStudentEmail } from "./domains";
import { findStaffByEmail, staffName } from "./staffAccounts";

// The Royal Roll Call RBAC, in one place. Who someone is comes from their sign-in; what they may
// do is looked up here on every request.
//
//   admin     Microsoft sign-in, email on the hse-ssot school admin list. Sees every club.
//   staff     Microsoft sign-in, @hse.k12.in.us, not an admin. Sees All Clubs, can create clubs,
//             assign THEMSELVES to a club (entering their staff ID the first time), delete clubs
//             they are assigned to, and add external staff to those clubs by email. They cannot
//             assign other HSE staff. staffId is null until their first self-assignment.
//   external  Email + password sign-in (invited). Only their assigned clubs' panels, plus Look Up.
//   student   Microsoft sign-in, @hsestudents.org, an hse-ssot student. Club execs also get the
//             student part of their club's panel.
//
// A signed-in person who fits none of these (an @hsestudents.org address hse-ssot doesn't know,
// or an external account that was removed) gets null, the same as signed out.

export type CurrentUser =
  | { kind: "admin"; email: string; fName: string; lName: string; adminId: string }
  | { kind: "staff"; email: string; fName: string; lName: string; staffId: number | null }
  | { kind: "external"; email: string; fName: string; lName: string; staffId: number }
  | { kind: "student"; email: string; fName: string; lName: string; studentId: number; gradClass: number | null };

export type UserKind = CurrentUser["kind"];

// Microsoft gives a display name like "Iroh Bennett" or "Bennett, Iroh".
function splitDisplayName(name: string | null | undefined, email: string): { fName: string; lName: string } {
  const clean = (name ?? "").trim();
  if (clean.includes(",")) {
    const [last, first] = clean.split(",", 2).map((s) => s.trim());
    return { fName: first ?? "", lName: last ?? "" };
  }
  if (clean) {
    const parts = clean.split(/\s+/);
    return { fName: parts.slice(0, -1).join(" ") || parts[0], lName: parts.length > 1 ? parts.at(-1)! : "" };
  }
  return { fName: email.split("@")[0], lName: "" };
}

/** The signed-in user, or null. Cached for the rest of the request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (isDevMode()) return devUser();

  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;

  if (session.user.method === "password") {
    const staff = await findStaffByEmail(email);
    if (!staff || staff.authType !== "external") return null;
    return { kind: "external", email: staff.email, fName: staff.fName ?? "", lName: staff.lName ?? "", staffId: staff.staffId };
  }

  // Microsoft (or dev) sign-in: the admin list wins, then the email's domain decides
  const admin = await findSchoolAdminByEmail(email);
  if (admin) return { kind: "admin", email, fName: admin.fName, lName: admin.lName, adminId: admin.adminId };

  if (isStaffEmail(email)) {
    const staff = await findStaffByEmail(email);
    const fallback = splitDisplayName(session.user.name, email);
    return {
      kind: "staff",
      email,
      fName: staff?.fName || fallback.fName,
      lName: staff?.lName || fallback.lName,
      staffId: staff?.staffId ?? null,
    };
  }

  if (isStudentEmail(email)) {
    const student = (await findStudentsByEmails([email])).get(email);
    if (!student || !student.active) return null;
    return {
      kind: "student",
      email,
      fName: student.fName,
      lName: student.lName,
      studentId: student.studentId,
      gradClass: student.gradClass ?? null,
    };
  }

  return null;
});

// Dev mode: the fixed person for this request's role (set by src/proxy.ts; see devAccounts.ts), no sign-in
async function devUser(): Promise<CurrentUser | null> {
  const role = (await headers()).get(DEV_ROLE_HEADER);
  if (!isDevRole(role)) return null;
  const { email, fName, lName } = DEV_ACCOUNTS[role];

  if (role === "admin") return { kind: "admin", email, fName, lName, adminId: "dev-admin" };
  if (role === "staff") {
    // No staff row until they first join a club (the staff ID prompt), like real staff
    const staff = await findStaffByEmail(email);
    return { kind: "staff", email, fName, lName, staffId: staff?.staffId ?? null };
  }
  const student = (await findStudentsByEmails([email])).get(email);
  if (!student) return null;
  return { kind: "student", email, fName, lName, studentId: student.studentId, gradClass: student.gradClass ?? null };
}

/** Where each kind of user lands after signing in. */
export function homeFor(user: CurrentUser): string {
  switch (user.kind) {
    case "admin":
      return "/admin/clubs";
    case "staff":
    case "external":
      return "/staff";
    case "student":
      return "/student";
  }
}

/** Display name for the nav. */
export const displayName = (user: CurrentUser) => staffName(user) ?? user.email;

//--------------------------------------------------------------------------------------//
//                                     Club access                                      //
//--------------------------------------------------------------------------------------//

/** How someone sees a club's panel: everything (Admin, Staff) or the exec sections (Student). */
export type ClubAccess = "Admin" | "Staff" | "Student";

const clubExists = async (clubId: number) => {
  const [club] = await db
    .select({ clubId: clubData.clubId })
    .from(clubData)
    .where(and(eq(clubData.clubId, clubId), eq(clubData.isDeleted, false)))
    .limit(1);
  return !!club;
};

export async function isAssignedToClub(staffId: number, clubId: number): Promise<boolean> {
  const [row] = await db
    .select({ num: clubStaffAssignment.num })
    .from(clubStaffAssignment)
    .where(and(eq(clubStaffAssignment.staffId, staffId), eq(clubStaffAssignment.clubId, clubId)))
    .limit(1);
  return !!row;
}

export async function isClubExec(studentId: number, clubId: number): Promise<boolean> {
  const [row] = await db
    .select({ num: studentClubMembership.num })
    .from(studentClubMembership)
    .where(
      and(
        eq(studentClubMembership.studentId, studentId),
        eq(studentClubMembership.clubId, clubId),
        eq(studentClubMembership.is_exec, true),
        // A missing status counts as active, as everywhere else
        sql`coalesce(${studentClubMembership.membership_status}, true)`,
      ),
    )
    .limit(1);
  return !!row;
}

/** This user's access to a club's panel, or null when they may not open it (or it doesn't exist). */
export async function clubAccessFor(user: CurrentUser | null, clubId: number): Promise<ClubAccess | null> {
  if (!user || !Number.isInteger(clubId) || clubId < 1 || clubId > 2_147_483_647 || !(await clubExists(clubId))) return null;
  switch (user.kind) {
    case "admin":
      return "Admin";
    case "staff":
    case "external":
      return user.staffId !== null && (await isAssignedToClub(user.staffId, clubId)) ? "Staff" : null;
    case "student":
      return (await isClubExec(user.studentId, clubId)) ? "Student" : null;
  }
}

/** The signed-in user's access to a club, cached per request. */
export const getClubAccess = cache(async (clubId: number): Promise<ClubAccess | null> =>
  clubAccessFor(await getCurrentUser(), clubId),
);

/** Every permission their exec roles in this club give a student (none for anyone else). */
export async function execPermissionsFor(studentId: number, clubId: number): Promise<PermissionKey[]> {
  const rows = await db
    .selectDistinct({ key: permissionsList.permissionKey })
    .from(studentRoleAssignment)
    .innerJoin(roleData, eq(roleData.roleId, studentRoleAssignment.roleId))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roleData.roleId))
    .innerJoin(permissionsList, eq(permissionsList.permissionId, rolePermissions.permissionId))
    .where(
      and(
        eq(studentRoleAssignment.studentId, studentId),
        eq(studentRoleAssignment.clubId, clubId),
        eq(roleData.clubId, clubId),
      ),
    );
  return rows.map((r) => r.key).filter(isPermissionKey);
}

/**
 * The signed-in user's club panel permissions: everything for staff and admins, their exec roles'
 * permissions for a club exec, nothing without access. Cached per request.
 */
export const getClubPermissions = cache(async (clubId: number): Promise<PermissionKey[]> => {
  const access = await getClubAccess(clubId);
  if (access === "Staff" || access === "Admin") return ALL_PERMISSION_KEYS;
  const user = await getCurrentUser();
  if (access !== "Student" || user?.kind !== "student") return [];
  return execPermissionsFor(user.studentId, clubId);
});
