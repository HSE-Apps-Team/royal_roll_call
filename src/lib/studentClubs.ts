import { db } from "@/db";
import {
  clubData,
  clubMemberGroups,
  studentClubGroupAssignment,
  studentClubMembership,
} from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";

// A student's clubs. Plain server code (not a server action) so the student's own pages and
// Look Up Students can share it. The server actions are the entry points for pages.

/** One club a student belongs to. */
export type StudentClub = {
  clubId: number;
  clubName: string;
  isExec: boolean;
  /** Always true for the student's own pages; Look Up Students also lists inactive memberships. */
  isActive: boolean;
  /** The student's member group in this club, or null when they are in none. */
  groupName: string | null;
};

export type ClubsOptions = { includeInactive?: boolean };

// A student's active clubs (inactive ones too with includeInactive), by club name. Deleted
// clubs are left out.
export const getClubsFor = async (
  studentId: number,
  { includeInactive = false }: ClubsOptions = {},
): Promise<StudentClub[]> => {
  const clubs = await db
    .select({
      clubId: clubData.clubId,
      clubName: clubData.clubName,
      isExec: studentClubMembership.is_exec,
      isActive: sql<boolean>`coalesce(${studentClubMembership.membership_status}, true)`,
    })
    .from(studentClubMembership)
    .innerJoin(clubData, eq(clubData.clubId, studentClubMembership.clubId))
    .where(
      and(
        eq(studentClubMembership.studentId, studentId),
        includeInactive ? undefined : sql`coalesce(${studentClubMembership.membership_status}, true)`,
        eq(clubData.isDeleted, false),
      ),
    )
    .orderBy(clubData.clubName);
  if (clubs.length === 0) return [];

  const groups = await db
    .select({ clubId: clubMemberGroups.clubId, groupName: clubMemberGroups.groupName })
    .from(studentClubGroupAssignment)
    .innerJoin(clubMemberGroups, eq(clubMemberGroups.groupId, studentClubGroupAssignment.groupId))
    .where(
      and(
        eq(studentClubGroupAssignment.studentId, studentId),
        inArray(
          clubMemberGroups.clubId,
          clubs.map((c) => c.clubId),
        ),
      ),
    );

  // A membership row can repeat; show each club once
  const seen = new Set<number>();
  return clubs
    .filter((c) => !seen.has(c.clubId) && seen.add(c.clubId))
    .map((c) => ({
      clubId: c.clubId,
      clubName: c.clubName ?? "",
      isExec: c.isExec ?? false,
      isActive: c.isActive,
      groupName: groups.find((g) => g.clubId === c.clubId)?.groupName ?? null,
    }));
};
