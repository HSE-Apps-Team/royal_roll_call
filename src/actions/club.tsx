"use server";

import { db } from "@/db";
import { clubData } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export type ClubConfig = {
  clubId: number;
  clubName: string;
  clubLogoFileId: string | null;
};

// Read
export const getClubConfigById = async (clubId: number): Promise<ClubConfig | null> => {
  const club = await db
    .select()
    .from(clubData)
    // A deleted club reads as missing, so every club panel page 404s
    .where(and(eq(clubData.clubId, clubId), eq(clubData.isDeleted, false)));
  if (!club[0]) return null;

  return {
    clubId: club[0].clubId,
    clubName: club[0].clubName ?? "",
    clubLogoFileId: club[0].clubLogoFileId,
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
  const clubName = data.clubName.trim().replace(/\s+/g, " ");
  if (!clubName) {
    return { success: false, error: "Club name is required." };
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
