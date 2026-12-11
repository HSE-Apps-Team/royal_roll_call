"use server";

import { assertUser } from "@/lib/auth/guards";
import { outreachDb } from "@/db/outreach";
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

// The signed-in student's active clubs, for My Clubs on Student Home. With includeOutreach,
// their active Royals Outreach clubs follow, marked as Outreach's.
export const getMyClubs = async ({ includeOutreach = false } = {}): Promise<StudentClub[]> => {
  const user = await assertUser("student");
  const [own, outreach] = await Promise.all([
    getClubsFor(user.studentId),
    includeOutreach ? getOutreachClubsFor(user.studentId) : Promise.resolve([]),
  ]);
  return [...own, ...outreach];
};

// Empty when Royals Outreach is not set up or cannot be reached, so Student Home still loads.
const getOutreachClubsFor = async (studentId: number): Promise<StudentClub[]> => {
  if (!outreachDb) return [];
  try {
    const clubs = await getClubsFor(studentId, { from: outreachDb });
    return clubs.map((c) => ({ ...c, outreach: true }));
  } catch (err) {
    console.error("Could not read Royals Outreach clubs", err);
    return [];
  }
};
