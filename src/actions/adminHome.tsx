"use server";

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { clubData, clubEventAttendance, clubEventTimes, clubEvents, studentClubMembership } from "@/db/schema";
import { assertUser } from "@/lib/auth/guards";
import { getStudentsByIds } from "@/lib/ssot";
import { schoolToday } from "@/lib/schoolDate";

// The admin home page: school-wide attendance for this school year (August to July).
// "Check ins" are Present and Late marks; the attendance rate is check ins out of everyone marked,
// the same as the club panel and Reports.

export type AdminHome = {
  schoolYear: string;
  checkIns: number;
  attendanceRate: number | null;
  clubs: number;
  studentsInClubs: number;
  /** August to this month. */
  months: { month: string; label: string; checkIns: number }[];
  today: { eventId: number; clubId: number; clubName: string; name: string; start: string | null; checkIns: number }[];
  clubLeaders: { clubId: number; clubName: string; rate: number; checkIns: number }[];
  studentLeaders: { studentId: number; name: string; checkIns: number }[];
};

const LEADERS = 8;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const cameIn = (status: string) => status === "Present" || status === "Late";
const rateOf = (inCount: number, marked: number) => (marked ? Math.round((inCount / marked) * 100) : null);

export const getAdminHome = async (): Promise<AdminHome> => {
  await assertUser("admin");
  const today = schoolToday();
  const [year, month] = today.split("-").map(Number);
  const startYear = month >= 8 ? year : year - 1;
  const yearStart = `${startYear}-08-01`;

  const liveClub = eq(clubData.isDeleted, false);
  const [clubs, members, events, marks] = await Promise.all([
    db.select({ clubId: clubData.clubId, clubName: clubData.clubName }).from(clubData).where(liveClub),
    db
      .selectDistinct({ studentId: studentClubMembership.studentId })
      .from(studentClubMembership)
      .innerJoin(clubData, eq(clubData.clubId, studentClubMembership.clubId))
      .where(and(liveClub, sql`coalesce(${studentClubMembership.membership_status}, true)`)),
    db
      .select({ eventId: clubEvents.eventId, clubId: clubEvents.clubId, name: clubEvents.name, date: clubEvents.date })
      .from(clubEvents)
      .innerJoin(clubData, eq(clubData.clubId, clubEvents.clubId))
      .where(and(liveClub, gte(clubEvents.date, yearStart))),
    db
      .select({ eventId: clubEventAttendance.eventId, studentId: clubEventAttendance.studentId, status: clubEventAttendance.status })
      .from(clubEventAttendance)
      .innerJoin(clubEvents, eq(clubEvents.eventId, clubEventAttendance.eventId))
      .where(gte(clubEvents.date, yearStart)),
  ]);

  const clubName = new Map(clubs.map((c) => [c.clubId, c.clubName ?? ""]));
  const eventById = new Map(events.map((e) => [e.eventId, e]));
  const yearMarks = marks.filter((m) => eventById.has(m.eventId));
  const checkIns = yearMarks.filter((m) => cameIn(m.status));

  // By month, August to now
  const months: AdminHome["months"] = [];
  for (let y = startYear, m = 8; y < year || (y === year && m <= month); m === 12 ? ((m = 1), y++) : m++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    months.push({
      month: key,
      label: MONTHS[m - 1],
      checkIns: checkIns.filter((c) => eventById.get(c.eventId)!.date.startsWith(key)).length,
    });
  }

  // Clubs ranked by attendance rate (clubs with marks only), then by check ins
  const perClub = new Map<number, { marked: number; in: number }>();
  for (const m of yearMarks) {
    const clubId = eventById.get(m.eventId)!.clubId;
    const t = perClub.get(clubId) ?? { marked: 0, in: 0 };
    t.marked++;
    if (cameIn(m.status)) t.in++;
    perClub.set(clubId, t);
  }
  const clubLeaders = [...perClub.entries()]
    .map(([clubId, t]) => ({ clubId, clubName: clubName.get(clubId) ?? "", rate: rateOf(t.in, t.marked) ?? 0, checkIns: t.in }))
    .sort((a, b) => b.rate - a.rate || b.checkIns - a.checkIns || a.clubName.localeCompare(b.clubName))
    .slice(0, LEADERS);

  // Students with the most check ins
  const perStudent = new Map<number, number>();
  for (const c of checkIns) perStudent.set(c.studentId, (perStudent.get(c.studentId) ?? 0) + 1);
  const topStudents = [...perStudent.entries()].sort((a, b) => b[1] - a[1]).slice(0, LEADERS);
  const names = await getStudentsByIds(topStudents.map(([id]) => id));
  const studentLeaders = topStudents.map(([studentId, n]) => {
    const s = names.get(studentId);
    return { studentId, name: s ? `${s.fName} ${s.lName}` : `Student ${studentId}`, checkIns: n };
  });

  // Today's events across the school, earliest start first
  const todays = events.filter((e) => e.date === today);
  const ids = todays.map((e) => e.eventId);
  const times = ids.length
    ? await db
        .select({ eventId: clubEventTimes.eventId, startTime: clubEventTimes.startTime })
        .from(clubEventTimes)
        .where(inArray(clubEventTimes.eventId, ids))
    : [];
  const firstStart = (eventId: number) =>
    times
      .filter((t) => t.eventId === eventId)
      .map((t) => t.startTime)
      .sort()[0] ?? null;
  const todayList = todays
    .map((e) => ({
      eventId: e.eventId,
      clubId: e.clubId,
      clubName: clubName.get(e.clubId) ?? "",
      name: e.name,
      start: firstStart(e.eventId),
      checkIns: checkIns.filter((c) => c.eventId === e.eventId).length,
    }))
    .sort((a, b) => (a.start ?? "99").localeCompare(b.start ?? "99") || a.clubName.localeCompare(b.clubName));

  return {
    schoolYear: `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`,
    checkIns: checkIns.length,
    attendanceRate: rateOf(checkIns.length, yearMarks.length),
    clubs: clubs.length,
    studentsInClubs: members.length,
    months,
    today: todayList,
    clubLeaders,
    studentLeaders,
  };
};
