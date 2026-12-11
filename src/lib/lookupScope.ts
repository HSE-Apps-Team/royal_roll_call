import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { clubData, clubStaffAssignment, studentClubMembership } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth/currentUser";

// Who the school-wide Look Up Students may show. Admins and HSE staff see every student. External
// staff only see members (active or not) of the clubs they are assigned to, and only those clubs'
// details. Plain server code, so the lookup and events actions can share it.

/** The clubs a user's Look Up is limited to, or null when it is not limited. */
export async function lookupClubIds(user: CurrentUser): Promise<Set<number> | null> {
  if (user.kind !== "external") return null;
  const rows = await db
    .select({ clubId: clubStaffAssignment.clubId })
    .from(clubStaffAssignment)
    .innerJoin(clubData, eq(clubData.clubId, clubStaffAssignment.clubId))
    .where(and(eq(clubStaffAssignment.staffId, user.staffId), eq(clubData.isDeleted, false)));
  return new Set(rows.flatMap((r) => (r.clubId === null ? [] : [r.clubId])));
}

/** Students with a membership (active or not) in any of these clubs. */
export async function membersOfClubs(clubIds: Set<number>): Promise<Set<number>> {
  if (clubIds.size === 0) return new Set();
  const rows = await db
    .select({ studentId: studentClubMembership.studentId })
    .from(studentClubMembership)
    .where(inArray(studentClubMembership.clubId, [...clubIds]));
  return new Set(rows.flatMap((r) => (r.studentId === null ? [] : [r.studentId])));
}

/** Whether this user's Look Up may show this student. */
export async function canLookUpStudent(clubIds: Set<number> | null, studentId: number): Promise<boolean> {
  if (clubIds === null) return true;
  if (clubIds.size === 0 || !Number.isInteger(studentId)) return false;
  const [row] = await db
    .select({ num: studentClubMembership.num })
    .from(studentClubMembership)
    .where(and(eq(studentClubMembership.studentId, studentId), inArray(studentClubMembership.clubId, [...clubIds])))
    .limit(1);
  return !!row;
}
