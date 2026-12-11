"use server";

import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { db } from "@/db";
import { clubData, clubStaffAssignment, passwordResets, staffInvites, staffUserData } from "@/db/schema";
import { isDevMode, isSchoolEmail, looksLikeEmail, normalizeEmail } from "@/lib/auth/domains";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { findStaffByEmail } from "@/lib/auth/staffAccounts";
import { sendPasswordResetEmail } from "@/lib/auth/staffEmails";
import { RESET_MINUTES, hashToken, minutesFromNow, newToken } from "@/lib/auth/tokens";

// Signing in and out, accepting staff invites, and password resets for external staff.

export type FormState = { error?: string; message?: string } | undefined;

// Only allow returning to a path on this site. Browsers read "/\host" (and "/<tab>/host") as
// "//host", so backslashes, spaces and control characters are refused along with "//".
const safeNext = (value: FormDataEntryValue | null): string => {
  const next = typeof value === "string" ? value : "";
  return /^\/(?![/\\])[^\\\x00-\x20\x7f]*$/.test(next) ? next : "/login";
};

const LOGIN_ERRORS: Record<string, string> = {
  missing: "Enter your email and password.",
  invalid: "That email and password don't match an account.",
  "use-microsoft": "HSE staff and students sign in with Microsoft instead.",
  "invalid-email": "Enter a full email address.",
  "dev-unknown-external": "No external staff account has that email. Dev sign-in takes school emails or existing external staff.",
};

const loginMessage = (error: unknown) => {
  const code = (error as { code?: string }).code ?? "";
  return LOGIN_ERRORS[code] ?? "Sign-in didn't work. Try again.";
};

//--------------------------------------------------------------------------------------//
//                                       Sign in                                        //
//--------------------------------------------------------------------------------------//

export async function signInWithMicrosoft(formData: FormData) {
  await signIn("microsoft-entra-id", { redirectTo: safeNext(formData.get("next")) });
}

export async function signInWithPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    await signIn("password", {
      email: normalizeEmail(formData.get("email")),
      password: String(formData.get("password") ?? ""),
      redirectTo: safeNext(formData.get("next")),
    });
  } catch (error) {
    if (error instanceof AuthError) return { error: loginMessage(error) };
    throw error; // the redirect after a successful sign-in
  }
}

/** DEV_MODE only: sign in as any school email, or an existing external staff email. */
export async function signInAsDev(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isDevMode()) return { error: "Dev sign-in is off." };
  try {
    await signIn("dev", { email: normalizeEmail(formData.get("email")), redirectTo: safeNext(formData.get("next")) });
  } catch (error) {
    if (error instanceof AuthError) return { error: loginMessage(error) };
    throw error;
  }
}

export async function signOutNow() {
  await signOut({ redirectTo: "/" });
}

//--------------------------------------------------------------------------------------//
//                                       Invites                                        //
//--------------------------------------------------------------------------------------//

const openInvites = (condition: ReturnType<typeof and>) =>
  db
    .select({ inviteId: staffInvites.inviteId, email: staffInvites.email, clubId: staffInvites.clubId, clubName: clubData.clubName })
    .from(staffInvites)
    .innerJoin(clubData, eq(clubData.clubId, staffInvites.clubId))
    .where(
      and(
        condition,
        isNull(staffInvites.acceptedAt),
        isNull(staffInvites.revokedAt),
        gt(staffInvites.expiresAt, new Date()),
        eq(clubData.isDeleted, false),
      ),
    );

/** What the invite page shows, or null when the link is used, withdrawn or expired. */
export async function getInvite(token: string): Promise<{ email: string; clubNames: string[] } | null> {
  if (!token) return null;
  const [invite] = await openInvites(and(eq(staffInvites.tokenHash, hashToken(token))));
  if (!invite) return null;

  // Every club this email is waiting on, so one account covers them all
  const all = await openInvites(and(sql`lower(${staffInvites.email}) = ${normalizeEmail(invite.email)}`));
  return { email: invite.email, clubNames: [...new Set(all.map((i) => i.clubName ?? ""))].filter(Boolean) };
}

const cleanName = (value: FormDataEntryValue | null) => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, 80);

export async function acceptInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const fName = cleanName(formData.get("fName"));
  const lName = cleanName(formData.get("lName"));
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!fName || !lName) return { error: "Enter your first and last name." };
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  if (password !== confirm) return { error: "The passwords don't match." };

  const [invite] = await openInvites(and(eq(staffInvites.tokenHash, hashToken(token))));
  if (!invite) return { error: "This invite link has already been used or has expired. Ask your club's staff to send a new one." };

  const email = normalizeEmail(invite.email);
  if (isSchoolEmail(email)) return { error: "HSE accounts sign in with Microsoft." };

  const existing = await findStaffByEmail(email);
  if (existing) {
    return { error: "This email already has an account. Sign in with it instead, or use Forgot Password." };
  }

  let staffId: number;
  try {
    [{ staffId }] = await db
      .insert(staffUserData)
      .values({ email, fName, lName, authType: "external", passwordHash: await hashPassword(password) })
      .returning({ staffId: staffUserData.staffId });
  } catch {
    // Two tabs submitting at once: the unique email index lets only one through
    return { error: "This email already has an account. Sign in with it instead." };
  }

  // Accept every open invite for this email, joining each of those clubs
  const invites = await openInvites(and(sql`lower(${staffInvites.email}) = ${email}`));
  if (invites.length > 0) {
    await db
      .insert(clubStaffAssignment)
      .values([...new Set(invites.map((i) => i.clubId))].map((clubId) => ({ clubId, staffId })))
      .onConflictDoNothing();
    await db
      .update(staffInvites)
      .set({ acceptedAt: new Date() })
      .where(inArray(staffInvites.inviteId, invites.map((i) => i.inviteId)));
  }

  try {
    await signIn("password", { email, password, redirectTo: "/staff" });
  } catch (error) {
    if (error instanceof AuthError) return { message: "Your account is ready. Sign in with your email and password." };
    throw error;
  }
}

//--------------------------------------------------------------------------------------//
//                                    Password reset                                    //
//--------------------------------------------------------------------------------------//

const RESET_SENT =
  "If that email has a Royal Roll Call staff account, a reset link is on its way. Check your inbox (and spam).";

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(formData.get("email"));
  if (!looksLikeEmail(email)) return { error: "Enter a full email address." };
  if (isSchoolEmail(email)) return { error: "HSE staff and students sign in with Microsoft, so there's no password to reset." };

  // Same answer whether or not the account exists, so the form can't be used to find accounts
  const staff = await findStaffByEmail(email);
  if (!staff || staff.authType !== "external") return { message: RESET_SENT };

  // At most one email every two minutes per account
  const [recent] = await db
    .select({ resetId: passwordResets.resetId })
    .from(passwordResets)
    .where(and(eq(passwordResets.staffId, staff.staffId), gt(passwordResets.createdAt, minutesFromNow(-2))))
    .limit(1);
  if (recent) return { message: RESET_SENT };

  const token = newToken();
  await db.insert(passwordResets).values({ staffId: staff.staffId, tokenHash: hashToken(token), expiresAt: minutesFromNow(RESET_MINUTES) });
  const sent = await sendPasswordResetEmail(staff.email, token, RESET_MINUTES);
  if ("error" in sent) console.error("[auth] Password reset email not sent:", sent.error);
  // (When sending is off, staffEmails logs the reset link to the server console instead.)
  return { message: RESET_SENT };
}

const findReset = async (token: string) => {
  if (!token) return null;
  const [reset] = await db
    .select({ resetId: passwordResets.resetId, staffId: passwordResets.staffId, email: staffUserData.email })
    .from(passwordResets)
    .innerJoin(staffUserData, eq(staffUserData.staffId, passwordResets.staffId))
    .where(
      and(
        eq(passwordResets.tokenHash, hashToken(token)),
        isNull(passwordResets.usedAt),
        gt(passwordResets.expiresAt, new Date()),
        eq(staffUserData.authType, "external"),
      ),
    )
    .limit(1);
  return reset ?? null;
};

export async function isResetTokenValid(token: string): Promise<boolean> {
  return (await findReset(token)) !== null;
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  if (password !== confirm) return { error: "The passwords don't match." };

  const reset = await findReset(token);
  if (!reset) return { error: "This reset link has already been used or has expired. Ask for a new one." };

  // Claim the link first; only one submit can win it
  const claimed = await db
    .update(passwordResets)
    .set({ usedAt: new Date() })
    .where(and(eq(passwordResets.resetId, reset.resetId), isNull(passwordResets.usedAt)))
    .returning({ resetId: passwordResets.resetId });
  if (claimed.length === 0) return { error: "This reset link has already been used. Ask for a new one." };

  await db
    .update(staffUserData)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(staffUserData.staffId, reset.staffId));
  // Use up any other open links for the account
  await db
    .update(passwordResets)
    .set({ usedAt: new Date() })
    .where(and(eq(passwordResets.staffId, reset.staffId), isNull(passwordResets.usedAt)));

  try {
    await signIn("password", { email: reset.email, password, redirectTo: "/staff" });
  } catch (error) {
    if (error instanceof AuthError) return { message: "Password changed. Sign in with your new password." };
    throw error;
  }
}
