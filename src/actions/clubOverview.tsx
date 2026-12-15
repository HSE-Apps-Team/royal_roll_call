"use server";

import { db } from "@/db";
import { studentClubMembership } from "@/db/schema";
import { and, count, eq, sql } from "drizzle-orm";
import { getClubName } from "@/actions/club";
import { getClubEvents, type ClubEventSummary } from "@/actions/events";
import { assertClubAccess } from "@/lib/auth/guards";
import { canSee } from "@/lib/canSee";
import { schoolToday } from "@/lib/schoolDate";

export type ClubOverview = {
  clubName: string;
  /** Active members. */
  members: number;
  /** Every event from today on. */
  upcomingCount: number;
  /**
   * Checked in (Present or Late) out of everyone expected, over the last few past events.
   * Null when the club has no past events yet.
   */
  recentAttendance: { attended: number; expected: number; events: number } | null;
  /** Events happening today, with their check in counts. */
  eventsToday: ClubEventSummary[];
  /** The soonest few events after today, soonest first. */
  upcomingEvents: ClubEventSummary[];
};

const UPCOMING_SHOWN = 3;
/** Past events counted toward Recent Attendance. */
const RECENT_EVENTS = 5;

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

// Everything the club panel Overview shows. Null when the club does not exist.
export const getClubOverview = async (clubId: number): Promise<ClubOverview | null> => {
  const { access, permissions } = await assertClubAccess(clubId, { section: "overview" });
  const today = schoolToday();
  // Every exec sees Overview, but only execs with an Events permission may read events
  // (getClubEvents would refuse the rest and the page would fail to load).
  const seesEvents = canSee("events", access, permissions);

  const [clubName, events, [members]] = await Promise.all([
    getClubName(clubId),
    seesEvents ? getClubEvents(clubId) : Promise.resolve([] as ClubEventSummary[]),
    db
      .select({ total: count() })
      .from(studentClubMembership)
      .where(
        and(
          eq(studentClubMembership.clubId, clubId),
          sql`coalesce(${studentClubMembership.membership_status}, true)`,
        ),
      ),
  ]);
  if (clubName === null) return null;

  const comingEvents = events.filter((e) => e.date >= today);
  // Events are soonest first, so the last few past ones are the most recent
  const recent = events.filter((e) => e.date < today).slice(-RECENT_EVENTS);
  const expected = recent.reduce((sum, e) => sum + e.total, 0);
  const attended = recent.reduce((sum, e) => sum + e.counts.Present + e.counts.Late, 0);

  return {
    clubName,
    members: members?.total ?? 0,
    upcomingCount: comingEvents.length,
    recentAttendance: recent.length > 0 ? { attended, expected, events: recent.length } : null,
    eventsToday: comingEvents.filter((e) => e.date === today),
    upcomingEvents: comingEvents.filter((e) => e.date > today).slice(0, UPCOMING_SHOWN),
  };
};
