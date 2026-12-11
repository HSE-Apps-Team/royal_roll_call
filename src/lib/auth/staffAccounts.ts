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

const MAX_FAILED_LOGINS = 10;
const LOCK_MINUTES = 15;

/**
 * The external staff account for this email and password, or null. Records the login time.
 * After MAX_FAILED_LOGINS wrong passwords in a row the account is locked for LOCK_MINUTES (the
 * login form gives the same "doesn't match" answer, so a lock doesn't reveal the account exists).
 */
export async function checkExternalLogin(email: string, password: string) {
  const row = await findStaffByEmail(email);
  if (!row || row.authType !== "external" || !row.passwordHash) {
    await burnPasswordCheck(password);
    return null;
  }
  if (row.lockedUntil && row.lockedUntil > new Date()) {
    await burnPasswordCheck(password);
    return null;
  }

  if (!(await verifyPassword(password, row.passwordHash))) {
    // Count atomically; the try that reaches the limit sets the lock and starts the count over
    await db
      .update(staffUserData)
      .set({
        failedLogins: sql`case when ${staffUserData.failedLogins} + 1 >= ${MAX_FAILED_LOGINS} then 0 else ${staffUserData.failedLogins} + 1 end`,
        lockedUntil: sql`case when ${staffUserData.failedLogins} + 1 >= ${MAX_FAILED_LOGINS} then now() + make_interval(mins => ${LOCK_MINUTES}) else ${staffUserData.lockedUntil} end`,
      })
      .where(eq(staffUserData.staffId, row.staffId));
    return null;
  }

  await db
    .update(staffUserData)
    .set({ lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null })
    .where(and(eq(staffUserData.staffId, row.staffId), eq(staffUserData.authType, "external")));
  return { staffId: row.staffId, email: row.email, name: staffName(row) };
}
