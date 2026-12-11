"use server";

import { db } from "@/db";
import { clubData, clubStaffAssignment, staffUserData, studentClubMembership } from "@/db/schema";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { CURRENT_STAFF_ID } from "@/lib/currentStaff";

export type CurrentStaff = {
  staffId: number;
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

export const getCurrentStaff = async (): Promise<CurrentStaff | null> => {
  const [staff] = await db.select().from(staffUserData).where(eq(staffUserData.staffId, CURRENT_STAFF_ID));
  if (!staff) return null;

  return { staffId: staff.staffId, fName: staff.fName ?? "", lName: staff.lName ?? "" };
};

// The clubs this staff member is assigned to, with each club's active member count.
export const getMyStaffClubs = async (): Promise<StaffClub[]> => {
  const clubs = await db
    .select({ clubId: clubData.clubId, clubName: clubData.clubName })
    .from(clubStaffAssignment)
    .innerJoin(clubData, eq(clubData.clubId, clubStaffAssignment.clubId))
    .where(and(eq(clubStaffAssignment.staffId, CURRENT_STAFF_ID), eq(clubData.isDeleted, false)))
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
