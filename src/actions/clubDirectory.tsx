"use server";

import { db } from "@/db";
import { clubData, clubStaffAssignment, staffUserData, studentClubMembership } from "@/db/schema";
import { count, eq, sql } from "drizzle-orm";
import { assertUser } from "@/lib/auth/guards";

// Reads for the All Clubs page (HSE staff and admins). Creating, deleting and staffing clubs
// live in src/actions/clubStaff.tsx, with the rules for who may do what.

/** A staff member, as shown on a club card and in the admin's Assign Existing Staff select. */
export type StaffMember = {
  staffId: number;
  fName: string;
  lName: string;
};

/** A club on the All Clubs page. */
export type DirectoryClubRow = {
  clubId: number;
  clubName: string;
  /** Active members (a missing status counts as active). */
  members: number;
  staff: StaffMember[];
  /** The signed-in staff member is assigned to this club. */
  mine: boolean;
};

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

// Every staff member (HSE and external), by last name then first name. Admins only.
export const getAllStaff = async (): Promise<StaffMember[]> => {
  await assertUser("admin");
  const staff = await db
    .select({ staffId: staffUserData.staffId, fName: staffUserData.fName, lName: staffUserData.lName })
    .from(staffUserData)
    .orderBy(staffUserData.lName, staffUserData.fName);

  return staff.map((s) => ({ staffId: s.staffId, fName: s.fName ?? "", lName: s.lName ?? "" }));
};

// Every club with its member count and assigned staff, for All Clubs.
export const getAllClubs = async (): Promise<DirectoryClubRow[]> => {
  const user = await assertUser("admin", "staff");
  const myStaffId = user.kind === "staff" ? user.staffId : null;

  const [clubs, members, staff] = await Promise.all([
    db
      .select({ clubId: clubData.clubId, clubName: clubData.clubName })
      .from(clubData)
      .where(eq(clubData.isDeleted, false))
      .orderBy(clubData.clubName),
    db
      .select({ clubId: studentClubMembership.clubId, n: count() })
      .from(studentClubMembership)
      .where(sql`coalesce(${studentClubMembership.membership_status}, true)`)
      .groupBy(studentClubMembership.clubId),
    db
      .select({
        clubId: clubStaffAssignment.clubId,
        staffId: staffUserData.staffId,
        fName: staffUserData.fName,
        lName: staffUserData.lName,
      })
      .from(clubStaffAssignment)
      .innerJoin(staffUserData, eq(staffUserData.staffId, clubStaffAssignment.staffId))
      .orderBy(staffUserData.lName, staffUserData.fName),
  ]);

  return clubs.map((c) => {
    const clubStaff = staff.filter((s) => s.clubId === c.clubId);
    return {
      clubId: c.clubId,
      clubName: c.clubName ?? "",
      members: members.find((m) => m.clubId === c.clubId)?.n ?? 0,
      staff: clubStaff.map((s) => ({ staffId: s.staffId, fName: s.fName ?? "", lName: s.lName ?? "" })),
      mine: myStaffId !== null && clubStaff.some((s) => s.staffId === myStaffId),
    };
  });
};
