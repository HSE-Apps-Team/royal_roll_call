"use server";

import { getClubName } from "@/actions/club";
import { getClubMembers } from "@/actions/members";
import { getClubAttendanceByStudent, type StudentEventRecord } from "@/actions/events";
import { assertClubAccess } from "@/lib/auth/guards";

/** One member, active or not, on the club's Look Up Students page. */
export type ClubLookupStudent = {
  studentId: number;
  isActive: boolean;
  isExec: boolean;
  /** Graduated or left the school. */
  leftSchool: boolean;
  fName: string;
  lName: string;
  email: string;
  gradClass: number | null;
  /** Every member group the student is in, e.g. "Freshmen, Tutors", or null for none. */
  groupName: string | null;
  /** The student's events in this club, soonest first. */
  events: StudentEventRecord[];
};

export type ClubLookup = {
  clubName: string;
  students: ClubLookupStudent[];
};

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

// Every member, inactive ones included, sorted by last name then first name.
export const getClubLookup = async (clubId: number): Promise<ClubLookup | null> => {
  await assertClubAccess(clubId, { section: "lookup" });
  const [clubName, members, attendance] = await Promise.all([
    getClubName(clubId),
    getClubMembers(clubId),
    getClubAttendanceByStudent(clubId),
  ]);
  if (clubName === null) return null;

  return {
    clubName,
    students: members.map((m) => ({
      studentId: m.studentId,
      isActive: m.isActive,
      isExec: m.isExec,
      leftSchool: m.leftSchool,
      fName: m.fName,
      lName: m.lName,
      email: m.email,
      gradClass: m.gradClass,
      groupName: m.groups.map((g) => g.groupName).join(", ") || null,
      events: attendance[m.studentId] ?? [],
    })),
  };
};
