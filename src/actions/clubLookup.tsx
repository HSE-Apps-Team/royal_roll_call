"use server";

import { getClubConfigById } from "@/actions/club";
import { getClubMembers } from "@/actions/members";
import { getClubAttendanceByStudent, type StudentEventRecord } from "@/actions/events";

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
  const [club, members, attendance] = await Promise.all([
    getClubConfigById(clubId),
    getClubMembers(clubId),
    getClubAttendanceByStudent(clubId),
  ]);
  if (!club) return null;

  return {
    clubName: club.clubName,
    students: members.map((m) => ({
      studentId: m.studentId,
      isActive: m.isActive,
      isExec: m.isExec,
      leftSchool: m.leftSchool,
      fName: m.fName,
      lName: m.lName,
      email: m.email,
      gradClass: m.gradClass,
      groupName: m.groupName,
      events: attendance[m.studentId] ?? [],
    })),
  };
};
