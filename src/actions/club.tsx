"use server";

import { db } from "@/db";
import { clubData } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { assertClubAccess } from "@/lib/auth/guards";

export type ClubConfig = {
  clubId: number;
  clubName: string;
  clubLogoFileId: string | null;
};

// A deleted club reads as missing, so every club panel page 404s
const readClub = async (clubId: number) => {
  const [club] = await db
    .select()
    .from(clubData)
    .where(and(eq(clubData.clubId, clubId), eq(clubData.isDeleted, false)));
  return club ?? null;
};

// Read
// The club's name for any section of its panel, club execs included.
export const getClubName = async (clubId: number): Promise<string | null> => {
  await assertClubAccess(clubId);
  const club = await readClub(clubId);
  return club ? (club.clubName ?? "") : null;
};

// The club's name and logo for the bar across the top of its panel, club execs included.
export const getClubBanner = async (
  clubId: number,
): Promise<{ clubName: string; clubLogoFileId: string | null } | null> => {
  await assertClubAccess(clubId);
  const club = await readClub(clubId);
  return club ? { clubName: club.clubName ?? "", clubLogoFileId: club.clubLogoFileId } : null;
};

// Club Config is staff only (canSee).
export const getClubConfigById = async (clubId: number): Promise<ClubConfig | null> => {
  await assertClubAccess(clubId, { section: "config" });
  const club = await readClub(clubId);
  if (!club) return null;

  return {
    clubId: club.clubId,
    clubName: club.clubName ?? "",
    clubLogoFileId: club.clubLogoFileId,
  };
};

// Update
export const updateClubConfigById = async (
  clubId: number,
  data: {
    clubName: string;
    clubLogoFileId: string | null;
  },
) => {
  await assertClubAccess(clubId, { section: "config", permission: "edit_config" });
  const clubName = String(data?.clubName ?? "").trim().replace(/\s+/g, " ");
  if (!clubName) {
    return { success: false, error: "Club name is required." };
  }
  if (clubName.length > 100) {
    return { success: false, error: "Club names can be up to 100 characters." };
  }

  await db
    .update(clubData)
    .set({
      clubName,
      clubLogoFileId: data.clubLogoFileId,
    })
    .where(eq(clubData.clubId, clubId));
  // return to display confirmation
  return { success: true, clubName };
};
