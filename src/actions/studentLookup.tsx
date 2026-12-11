"use server";

import { getStudentEvents, type StudentEventRecord } from "@/actions/events";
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
// TODO: check the session is staff or admin once auth is added
export const getStudentIndex = async (): Promise<StudentIndexEntry[]> => {
  const students = await getAllStudents();

  return students.map((s) => ({
    studentId: s.studentId,
    fName: s.fName,
    lName: s.lName,
    email: s.email,
    gradClass: s.gradClass,
    active: s.active,
  }));
};

// Every club involvement, not just the clubs the staff member sponsors.
// TODO: check the session is staff or admin once auth is added
export const getStudentLookupDetail = async (studentId: number): Promise<StudentLookupDetail> => {
  const [clubs, events] = await Promise.all([
    getClubsFor(studentId, { includeInactive: true }),
    getStudentEvents(studentId),
  ]);

  return {
    clubs,
    events: events.map((e) => ({
      eventId: e.eventId,
      clubName: e.clubName,
      name: e.name,
      date: e.date,
      status: e.attendance?.status ?? null,
    })),
  };
};
