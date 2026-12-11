"use server";

import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/db";
import { clubData, clubStaffAssignment, staffInvites, staffUserData } from "@/db/schema";
import { isSchoolEmail, looksLikeEmail, normalizeEmail } from "@/lib/auth/domains";
import { assertUser, NotAllowedError } from "@/lib/auth/guards";
import { getCurrentUser, isAssignedToClub, type CurrentUser } from "@/lib/auth/currentUser";
import { findStaffByEmail, staffName } from "@/lib/auth/staffAccounts";
import { sendAddedToClubEmail, sendInviteEmail } from "@/lib/auth/staffEmails";
import { INVITE_DAYS, daysFromNow, hashToken, newToken } from "@/lib/auth/tokens";

// Who staffs which club.
//
//  - HSE staff assign THEMSELVES to clubs (never each other). The first time, they enter their
//    school staff ID once, which makes their staff_user_data row.
//  - HSE staff assigned to a club add external staff (coaches etc.) by email: an existing account
//    is assigned and emailed; a new email gets an invite link to make an account.
//  - HSE staff can create clubs (and are assigned to them) and delete clubs they're assigned to.
//  - Admins can do all of this for any club, and assign any staff member directly.
//  - External staff can't change who staffs a club.

export type ActionResult = { success: true; message?: string } | { success: false; error: string; needsStaffId?: boolean };

export type ClubStaffMember = {
  staffId: number;
  fName: string;
  lName: string;
  email: string;
  kind: "hse" | "external";
  isMe: boolean;
};

export type PendingInvite = { inviteId: number; email: string; expiresAt: Date };

export type ClubStaffList = {
  staff: ClubStaffMember[];
  invites: PendingInvite[];
  /** Whether the signed-in user may add external staff here (and remove them, and withdraw invites). */
  canManageExternal: boolean;
  /** Admins only: may assign any existing staff member directly. */
  canAssignAnyone: boolean;
};

const fail = (error: string, extra: Partial<Extract<ActionResult, { success: false }>> = {}): ActionResult => ({
  success: false,
  error,
  ...extra,
});

const MAX_STAFF_ID_LENGTH = 20;

/** Admin, or an HSE staff member assigned to the club. */
async function canManageClubStaff(user: CurrentUser, clubId: number): Promise<boolean> {
  if (user.kind === "admin") return true;
  if (user.kind !== "staff" || user.staffId === null) return false;
  return isAssignedToClub(user.staffId, clubId);
}

const liveClub = async (clubId: number) => {
  const [club] = await db
    .select({ clubId: clubData.clubId, clubName: clubData.clubName })
    .from(clubData)
    .where(and(eq(clubData.clubId, clubId), eq(clubData.isDeleted, false)))
    .limit(1);
  return club ?? null;
};

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

/** Whether the signed-in HSE staff member still has to enter their staff ID (first self-assignment). */
export async function getMyStaffSetup(): Promise<{ needsStaffId: boolean }> {
  const user = await getCurrentUser();
  return { needsStaffId: user?.kind === "staff" && user.staffId === null };
}

/** A club's staff and open invites, for the Manage Staff dialog. */
export async function getClubStaffList(clubId: number): Promise<ClubStaffList> {
  const user = await assertUser("admin", "staff", "external");
  const myStaffId = user.kind === "admin" ? null : user.staffId;
  const manage = await canManageClubStaff(user, clubId);
  // Admins and HSE staff see every club's staff (All Clubs shows them); external staff only their own clubs'
  if (user.kind === "external" && !(await isAssignedToClub(user.staffId, clubId))) throw new NotAllowedError();

  const [staff, invites] = await Promise.all([
    db
      .select({
        staffId: staffUserData.staffId,
        fName: staffUserData.fName,
        lName: staffUserData.lName,
        email: staffUserData.email,
        authType: staffUserData.authType,
      })
      .from(clubStaffAssignment)
      .innerJoin(staffUserData, eq(staffUserData.staffId, clubStaffAssignment.staffId))
      .where(eq(clubStaffAssignment.clubId, clubId))
      .orderBy(staffUserData.lName, staffUserData.fName),
    manage
      ? db
          .select({ inviteId: staffInvites.inviteId, email: staffInvites.email, expiresAt: staffInvites.expiresAt })
          .from(staffInvites)
          .where(
            and(
              eq(staffInvites.clubId, clubId),
              isNull(staffInvites.acceptedAt),
              isNull(staffInvites.revokedAt),
              gt(staffInvites.expiresAt, new Date()),
            ),
          )
          .orderBy(staffInvites.email)
      : Promise.resolve([]),
  ]);

  return {
    staff: staff.map((s) => ({
      staffId: s.staffId,
      fName: s.fName ?? "",
      lName: s.lName ?? "",
      email: s.email,
      kind: s.authType === "external" ? "external" : "hse",
      isMe: s.staffId === myStaffId,
    })),
    invites,
    canManageExternal: manage,
    canAssignAnyone: user.kind === "admin",
  };
}

//--------------------------------------------------------------------------------------//
//                                  Assigning yourself                                  //
//--------------------------------------------------------------------------------------//

/**
 * HSE staff only: makes the staff row the first time (with their school staff ID) and returns it.
 * Returns null (with needsStaffId) when they have no row yet and didn't send an ID.
 */
async function ensureMyStaffRow(
  user: Extract<CurrentUser, { kind: "staff" }>,
  schoolStaffId: string | undefined,
): Promise<number | ActionResult> {
  if (user.staffId !== null) return user.staffId;

  const id = String(schoolStaffId ?? "").trim();
  if (!id) return fail("Enter your staff ID to finish setting up your account.", { needsStaffId: true });
  if (id.length > MAX_STAFF_ID_LENGTH || !/^[A-Za-z0-9-]+$/.test(id)) {
    return fail("Enter your staff ID using only letters and numbers.", { needsStaffId: true });
  }

  const [row] = await db
    .insert(staffUserData)
    .values({ email: normalizeEmail(user.email), fName: user.fName, lName: user.lName, authType: "microsoft", schoolStaffId: id })
    .onConflictDoNothing()
    .returning({ staffId: staffUserData.staffId });
  if (row) return row.staffId;

  // Another tab got there first
  const existing = await findStaffByEmail(user.email);
  return existing ? existing.staffId : fail("Couldn't set up your account. Try again.");
}

export async function assignMyselfToClub(clubId: number, schoolStaffId?: string): Promise<ActionResult> {
  const user = await assertUser("staff");
  const club = await liveClub(clubId);
  if (!club) return fail("That club no longer exists.");

  const staffId = await ensureMyStaffRow(user, schoolStaffId);
  if (typeof staffId !== "number") return staffId;

  await db.insert(clubStaffAssignment).values({ clubId, staffId }).onConflictDoNothing();
  refresh();
  return { success: true, message: `You're now staff for ${club.clubName}.` };
}

export async function unassignMyselfFromClub(clubId: number): Promise<ActionResult> {
  const user = await assertUser("staff", "external");
  if (user.staffId === null) return { success: true };

  await db
    .delete(clubStaffAssignment)
    .where(and(eq(clubStaffAssignment.clubId, clubId), eq(clubStaffAssignment.staffId, user.staffId)));
  refresh();
  return { success: true };
}

//--------------------------------------------------------------------------------------//
//                                    External staff                                    //
//--------------------------------------------------------------------------------------//

export async function addExternalStaff(clubId: number, rawEmail: string): Promise<ActionResult> {
  const user = await assertUser("admin", "staff");
  if (!(await canManageClubStaff(user, clubId))) {
    return fail("Assign yourself to this club first, then you can add staff to it.");
  }
  const club = await liveClub(clubId);
  if (!club) return fail("That club no longer exists.");

  const email = normalizeEmail(rawEmail);
  if (!looksLikeEmail(email)) return fail("Enter a full email address.");
  if (isSchoolEmail(email)) {
    return fail("HSE staff sign in with Microsoft and assign themselves from All Clubs, and students are added as members.");
  }

  const me = staffName(user) ?? "A staff member";
  const clubName = club.clubName ?? "a club";
  const existing = await findStaffByEmail(email);

  if (existing) {
    if (existing.authType !== "external") return fail("That email belongs to HSE staff, who assign themselves.");
    if (await isAssignedToClub(existing.staffId, clubId)) return fail(`${staffName(existing) ?? email} is already staff for ${clubName}.`);

    await db.insert(clubStaffAssignment).values({ clubId, staffId: existing.staffId }).onConflictDoNothing();
    const sent = await sendAddedToClubEmail(existing.email, clubName, me);
    refresh();
    const who = staffName(existing) ?? email;
    return {
      success: true,
      message: sent.sent
        ? `${who} was added and emailed.`
        : "skipped" in sent
          ? `${who} was added. (Email is turned off, so they weren't notified.)`
          : `${who} was added, but the email didn't send (${sent.error}).`,
    };
  }

  // New person: withdraw any older open invite to this club, then send a fresh one
  await db
    .update(staffInvites)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(staffInvites.clubId, clubId),
        sql`lower(${staffInvites.email}) = ${email}`,
        isNull(staffInvites.acceptedAt),
        isNull(staffInvites.revokedAt),
      ),
    );
  const token = newToken();
  await db.insert(staffInvites).values({
    email,
    clubId,
    tokenHash: hashToken(token),
    invitedBy: user.kind === "staff" ? user.staffId : null,
    expiresAt: daysFromNow(INVITE_DAYS),
  });
  const sent = await sendInviteEmail(email, clubName, me, token, INVITE_DAYS);
  refresh();
  if (sent.sent) return { success: true, message: `Invite sent to ${email}.` };
  if ("skipped" in sent) {
    return { success: true, message: `Invite saved for ${email}. Email is turned off, so the link is in the server log instead.` };
  }
  return fail(`The invite was saved, but the email didn't send (${sent.error}). Try again in a minute.`);
}

export async function revokeInvite(inviteId: number): Promise<ActionResult> {
  const user = await assertUser("admin", "staff");
  const [invite] = await db.select({ clubId: staffInvites.clubId }).from(staffInvites).where(eq(staffInvites.inviteId, inviteId));
  if (!invite) return { success: true };
  if (!(await canManageClubStaff(user, invite.clubId))) throw new NotAllowedError();

  await db.update(staffInvites).set({ revokedAt: new Date() }).where(and(eq(staffInvites.inviteId, inviteId), isNull(staffInvites.acceptedAt)));
  refresh();
  return { success: true };
}

/** Admins remove anyone; HSE staff assigned to the club remove external staff (and themselves). */
export async function removeStaffFromClub(clubId: number, staffId: number): Promise<ActionResult> {
  const user = await assertUser("admin", "staff");
  const isMe = user.kind === "staff" && user.staffId === staffId;
  if (!isMe) {
    if (!(await canManageClubStaff(user, clubId))) throw new NotAllowedError();
    if (user.kind !== "admin") {
      const [target] = await db.select({ authType: staffUserData.authType }).from(staffUserData).where(eq(staffUserData.staffId, staffId));
      if (target?.authType !== "external") return fail("HSE staff remove themselves; you can only remove external staff.");
    }
  }

  await db.delete(clubStaffAssignment).where(and(eq(clubStaffAssignment.clubId, clubId), eq(clubStaffAssignment.staffId, staffId)));
  refresh();
  return { success: true };
}

/** Admins only: assign an existing staff member (HSE or external) directly. */
export async function adminAssignStaff(clubId: number, staffId: number): Promise<ActionResult> {
  await assertUser("admin");
  if (!(await liveClub(clubId))) return fail("That club no longer exists.");
  await db.insert(clubStaffAssignment).values({ clubId, staffId }).onConflictDoNothing();
  refresh();
  return { success: true };
}

//--------------------------------------------------------------------------------------//
//                                 Creating and deleting                                //
//--------------------------------------------------------------------------------------//

/** HSE staff create a club and are assigned to it (entering their staff ID the first time). Admins just create it. */
export async function createClub(name: string, schoolStaffId?: string): Promise<ActionResult & { clubId?: number }> {
  const user = await assertUser("admin", "staff");
  const clubName = name.trim().replace(/\s+/g, " ");
  if (!clubName) return fail("Club name is required.");
  if (clubName.length > 100) return fail("Club names can be up to 100 characters.");

  const [existing] = await db
    .select({ clubId: clubData.clubId })
    .from(clubData)
    // A deleted club's name can be reused
    .where(and(sql`lower(${clubData.clubName}) = lower(${clubName})`, eq(clubData.isDeleted, false)));
  if (existing) return fail(`${clubName} already exists.`);

  let staffId: number | null = null;
  if (user.kind === "staff") {
    const ensured = await ensureMyStaffRow(user, schoolStaffId);
    if (typeof ensured !== "number") return ensured;
    staffId = ensured;
  }

  const [club] = await db.insert(clubData).values({ clubName }).returning({ clubId: clubData.clubId });
  if (staffId !== null) await db.insert(clubStaffAssignment).values({ clubId: club.clubId, staffId });

  refresh();
  return { success: true, clubId: club.clubId, message: `${clubName} was created.` };
}

/** Admins delete any club; HSE staff delete clubs they're assigned to. Soft delete keeps attendance history. */
export async function deleteClub(clubId: number): Promise<ActionResult> {
  const user = await assertUser("admin", "staff");
  if (!(await canManageClubStaff(user, clubId))) throw new NotAllowedError("Only staff assigned to this club can delete it.");

  await db.update(clubData).set({ isDeleted: true }).where(eq(clubData.clubId, clubId));
  // Open invites to a deleted club stop working
  await db.update(staffInvites).set({ revokedAt: new Date() }).where(and(eq(staffInvites.clubId, clubId), isNull(staffInvites.acceptedAt)));

  refresh();
  return { success: true };
}
