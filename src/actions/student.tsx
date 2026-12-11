"use server";

import { assertUser } from "@/lib/auth/guards";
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

// The signed-in student (from hse-ssot, looked up at sign-in).
export const getCurrentStudent = async (): Promise<CurrentStudent> => {
  const user = await assertUser("student");
  return { studentId: user.studentId, fName: user.fName, lName: user.lName, gradClass: user.gradClass };
};

// The signed-in student's active clubs, for My Clubs on Student Home.
export const getMyClubs = async (): Promise<StudentClub[]> => {
  const user = await assertUser("student");
  return getClubsFor(user.studentId);
};
