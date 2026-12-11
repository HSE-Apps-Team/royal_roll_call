"use server";

import { CURRENT_STUDENT_ID } from "@/lib/currentStudent";
import { getStudent } from "@/lib/ssot";
import { getClubsFor, type StudentClub } from "@/lib/studentClubs";

export type { StudentClub } from "@/lib/studentClubs";

export type CurrentStudent = {
  studentId: number;
  fName: string;
  lName: string;
  /** Graduation year ("Class Of 2029"); null when the school record has none. */
  gradClass: number | null;
};

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

// The signed-in student from hse-ssot, or null when hse-ssot has no such student.
export const getCurrentStudent = async (): Promise<CurrentStudent | null> => {
  const student = await getStudent(CURRENT_STUDENT_ID);
  if (!student) return null;

  return {
    studentId: student.studentId,
    fName: student.fName,
    lName: student.lName,
    gradClass: student.gradClass,
  };
};

// The signed-in student's active clubs, for My Clubs on Student Home.
export const getMyClubs = async (): Promise<StudentClub[]> => getClubsFor(CURRENT_STUDENT_ID);
