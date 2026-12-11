"use server";

import { getStudentEvents, type StudentEventRecord } from "@/actions/events";
import { assertUser, NotAllowedError } from "@/lib/auth/guards";
import { canLookUpStudent, lookupClubIds, membersOfClubs } from "@/lib/lookupScope";
import { getAllStudents } from "@/lib/ssot";
import { getClubsFor, type StudentClub } from "@/lib/studentClubs";

/** A student in the Look Up Students search. Clubs and events load when the student is picked. */
export type StudentIndexEntry = {
  studentId: number;
  fName: string;
  lName: string;
  email: string;
  gradClass: number | null;
  /** False once the student graduated or left the school. Their history stays viewable. */
  active: boolean;
};

/** One student's clubs (inactive memberships too) and their required events in every club. */
export type StudentLookupDetail = {
  clubs: StudentClub[];
  /** Soonest first. */
  events: StudentEventRecord[];
};

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

// Every student in the school, students who left included, by last name then first name.
// External staff only get the members (active or not) of the clubs they are assigned to.
export const getStudentIndex = async (): Promise<StudentIndexEntry[]> => {
  const user = await assertUser("admin", "staff", "external");
  const clubIds = await lookupClubIds(user);

  const [students, allowed] = await Promise.all([
    getAllStudents(),
    clubIds === null ? Promise.resolve(null) : membersOfClubs(clubIds),
  ]);

  return students
    .filter((s) => allowed === null || allowed.has(s.studentId))
    .map((s) => ({
      studentId: s.studentId,
      fName: s.fName,
      lName: s.lName,
      email: s.email,
      gradClass: s.gradClass,
      active: s.active,
    }));
};

// Every club involvement, not just the clubs the staff member sponsors. External staff only
// see students in their assigned clubs, and only those clubs' memberships and events.
export const getStudentLookupDetail = async (studentId: number): Promise<StudentLookupDetail> => {
  const user = await assertUser("admin", "staff", "external");
  const clubIds = await lookupClubIds(user);
  if (!(await canLookUpStudent(clubIds, studentId))) throw new NotAllowedError();

  const [clubs, events] = await Promise.all([
    getClubsFor(studentId, { includeInactive: true }),
    // getStudentEvents applies the same external staff limit to events
    getStudentEvents(studentId),
  ]);

  return {
    clubs: clubIds === null ? clubs : clubs.filter((c) => clubIds.has(c.clubId)),
    events: events.map((e) => ({
      eventId: e.eventId,
      source: e.source,
      clubName: e.clubName,
      name: e.name,
      date: e.date,
      status: e.attendance?.status ?? null,
    })),
  };
};
