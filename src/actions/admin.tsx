"use server";

import { assertUser } from "@/lib/auth/guards";

export type CurrentAdmin = {
  adminId: string;
  fName: string;
  lName: string;
};

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

// Roll Call's admins are the school admins in hse-ssot (school_admin_data)
export const getCurrentAdmin = async (): Promise<CurrentAdmin> => {
  const user = await assertUser("admin");
  return { adminId: user.adminId, fName: user.fName, lName: user.lName };
};
