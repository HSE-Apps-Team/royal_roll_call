import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { staffUserData } from "@/db/schema";
import { burnPasswordCheck, verifyPassword } from "./password";
import { normalizeEmail } from "./domains";

// Lookups on staff_user_data used by sign-in and the current-user check.

export type StaffRow = typeof staffUserData.$inferSelect;

const byEmail = (email: string) => sql`lower(${staffUserData.email}) = ${normalizeEmail(email)}`;

export async function findStaffByEmail(email: string): Promise<StaffRow | null> {
  const [row] = await db.select().from(staffUserData).where(byEmail(email)).limit(1);
  return row ?? null;
}

export async function findExternalStaffByEmail(email: string) {
  const row = await findStaffByEmail(email);
  if (!row || row.authType !== "external") return null;
  return { staffId: row.staffId, email: row.email, name: staffName(row) };
}

export const staffName = (row: Pick<StaffRow, "fName" | "lName">) =>
  [row.fName, row.lName].filter(Boolean).join(" ") || null;

/** The external staff account for this email and password, or null. Records the login time. */
export async function checkExternalLogin(email: string, password: string) {
  const row = await findStaffByEmail(email);
  if (!row || row.authType !== "external" || !row.passwordHash) {
    await burnPasswordCheck(password);
    return null;
  }
  if (!(await verifyPassword(password, row.passwordHash))) return null;

  await db
    .update(staffUserData)
    .set({ lastLoginAt: new Date() })
    .where(and(eq(staffUserData.staffId, row.staffId), eq(staffUserData.authType, "external")));
  return { staffId: row.staffId, email: row.email, name: staffName(row) };
}
