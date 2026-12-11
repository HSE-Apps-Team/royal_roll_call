"use server";

import { db } from "@/db";
import { clubData, clubStaffAssignment, studentClubMembership } from "@/db/schema";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { assertUser } from "@/lib/auth/guards";

export type CurrentStaff = {
  /** Null for HSE staff who haven't joined a club yet. */
  staffId: number | null;
  external: boolean;
  fName: string;
  lName: string;
};

/** A club the staff member sponsors, on Staff Home. */
export type StaffClub = {
  clubId: number;
  clubName: string;
  /** Active members. */
  members: number;
};

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

export const getCurrentStaff = async (): Promise<CurrentStaff> => {
  const user = await assertUser("staff", "external");
  return { staffId: user.staffId, external: user.kind === "external", fName: user.fName, lName: user.lName };
};

// The clubs this staff member is assigned to, with each club's active member count.
export const getMyStaffClubs = async (): Promise<StaffClub[]> => {
  const { staffId } = await assertUser("staff", "external");
  if (staffId === null) return [];

  const clubs = await db
    .select({ clubId: clubData.clubId, clubName: clubData.clubName })
    .from(clubStaffAssignment)
    .innerJoin(clubData, eq(clubData.clubId, clubStaffAssignment.clubId))
    .where(and(eq(clubStaffAssignment.staffId, staffId), eq(clubData.isDeleted, false)))
    .orderBy(clubData.clubName);
  if (clubs.length === 0) return [];

  const members = await db
    .select({ clubId: studentClubMembership.clubId, n: count() })
    .from(studentClubMembership)
    .where(
      and(
        inArray(
          studentClubMembership.clubId,
          clubs.map((c) => c.clubId),
        ),
        sql`coalesce(${studentClubMembership.membership_status}, true)`,
      ),
    )
    .groupBy(studentClubMembership.clubId);

  return clubs.map((c) => ({
    clubId: c.clubId,
    clubName: c.clubName ?? "",
    members: members.find((m) => m.clubId === c.clubId)?.n ?? 0,
  }));
};
