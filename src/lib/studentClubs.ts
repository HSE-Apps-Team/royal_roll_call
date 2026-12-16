import { db } from "@/db";
import type { AppDb } from "@/db/outreach";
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
  /** The student's member groups in this club, e.g. "Freshmen, Tutors", or null when they are in none. */
  groupName: string | null;
  /** A Royals Outreach club, read from its database. Its ID only means something there. */
  outreach?: boolean;
};

export type ClubsOptions = {
  includeInactive?: boolean;
  /** The database to read: this app's by default, or Royals Outreach's (read only). */
  from?: AppDb;
};

// A student's active clubs (inactive ones too with includeInactive), by club name. Deleted
// clubs are left out.
export const getClubsFor = async (
  studentId: number,
  { includeInactive = false, from = db }: ClubsOptions = {},
): Promise<StudentClub[]> => {
  const clubs = await from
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

  const groups = await from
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
      // A student can be in several groups in one club
      groupName:
        [...new Set(groups.filter((g) => g.clubId === c.clubId && g.groupName).map((g) => g.groupName!))]
          .sort((a, b) => a.localeCompare(b))
          .join(", ") || null,
    }));
};
