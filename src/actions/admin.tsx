"use server";

import { findSchoolAdminByEmail } from "@/lib/ssot";
import { CURRENT_ADMIN_EMAIL } from "@/lib/currentAdmin";

export type CurrentAdmin = {
  adminId: string;
  fName: string;
  lName: string;
};

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

// Roll Call's admins are the school admins in hse-ssot (school_admin_data)
export const getCurrentAdmin = async (): Promise<CurrentAdmin | null> => {
  const admin = await findSchoolAdminByEmail(CURRENT_ADMIN_EMAIL);
  if (!admin) return null;

  return { adminId: admin.adminId, fName: admin.fName, lName: admin.lName };
};
