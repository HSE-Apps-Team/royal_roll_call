"use server";

import { eq, getTableColumns, getTableName, isNull, isTable, and, gt } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { outreachDb, type AppDb } from "@/db/outreach";
import * as schema from "@/db/schema";
import {
  clubData,
  clubEventAttendance,
  clubEventGroups,
  clubEventTimes,
  clubEvents,
  clubMemberGroups,
  clubStaffAssignment,
  permissionsList,
  roleData,
  rolePermissions,
  staffInvites,
  staffUserData,
  studentClubGroupAssignment,
  studentClubMembership,
  studentRoleAssignment,
} from "@/db/schema";
import { assertUser } from "@/lib/auth/guards";
import { getAllStudents } from "@/lib/ssot";
import { schoolToday } from "@/lib/schoolDate";

// The admin Reports page. Everything is read here in one go and each file is built in the
// browser (src/lib/reports.ts), the same way Royals Outreach's Reports page works.
// Deleted clubs are left out everywhere except Export All Tables.

export type ReportStudent = { studentId: number; fName: string; lName: string; email: string; gradClass: number; active: boolean };
export type ReportClub = { clubId: number; clubName: string };
export type ReportStaff = {
  staffId: number;
  fName: string;
  lName: string;
  email: string;
  type: "HSE" | "External";
  schoolStaffId: string | null;
};

export type ReportData = {
  today: string;
  /** Royals Outreach's clubs, members, groups, events and attendance are merged in. */
  outreachIncluded: boolean;
  clubs: ReportClub[];
  /** Every student hse-ssot has, keyed in the browser by ID. */
  students: ReportStudent[];
  staff: ReportStaff[];
  staffAssignments: { clubId: number; staffId: number }[];
  /** Outside staff invited by email who haven't made their account yet. */
  pendingInvites: { clubId: number; email: string; invitedAt: string; expiresAt: string }[];
  memberships: { clubId: number; studentId: number; active: boolean; isExec: boolean }[];
  groups: { groupId: number; clubId: number; groupName: string }[];
  groupAssignments: { groupId: number; studentId: number }[];
  roles: { roleId: number; clubId: number; roleName: string; permissions: string[] }[];
  roleAssignments: { roleId: number; clubId: number; studentId: number }[];
  events: { eventId: number; clubId: number; name: string; date: string }[];
  eventTimes: { timeId: number; eventId: number; label: string | null; startTime: string; endTime: string; location: string | null }[];
  eventGroups: { eventId: number; groupId: number }[];
  attendance: {
    eventId: number;
    studentId: number;
    status: string;
    timeId: number | null;
    method: string;
    isWalkIn: boolean;
    markedAt: string;
  }[];
};

export type Cell = string | number | boolean | null;
export type TableDump = { name: string; headers: string[]; rows: Cell[][] };

//--------------------------------------------------------------------------------------//
//                                   Other Functions                                    //
//--------------------------------------------------------------------------------------//

const liveClub = eq(clubData.isDeleted, false);

const toCell = (value: unknown): Cell => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "object" && !Array.isArray(value)) return JSON.stringify(value);
  return String(value);
};

// Never exported: password hashes, and the hashes of invite and reset links
const SECRET_COLUMNS = new Set(["password_hash", "token_hash"]);
const SECRET_TABLES = new Set(["password_resets"]);

//--------------------------------------------------------------------------------------//
//                                         Read                                         //
//--------------------------------------------------------------------------------------//

// Clubs and their members, groups, events and attendance: the part of the data both apps have,
// so it can be read from Royals Outreach's database too
const readHistory = async (from: AppDb) => {
  const [clubs, memberships, groups, groupAssignments, events, eventTimes, eventGroups, attendance] = await Promise.all([
    from.select({ clubId: clubData.clubId, clubName: clubData.clubName }).from(clubData).where(liveClub),
    from
      .select({
        clubId: studentClubMembership.clubId,
        studentId: studentClubMembership.studentId,
        active: studentClubMembership.membership_status,
        isExec: studentClubMembership.is_exec,
      })
      .from(studentClubMembership)
      .innerJoin(clubData, eq(clubData.clubId, studentClubMembership.clubId))
      .where(liveClub),
    from
      .select({ groupId: clubMemberGroups.groupId, clubId: clubMemberGroups.clubId, groupName: clubMemberGroups.groupName })
      .from(clubMemberGroups)
      .innerJoin(clubData, eq(clubData.clubId, clubMemberGroups.clubId))
      .where(liveClub),
    from.select({ groupId: studentClubGroupAssignment.groupId, studentId: studentClubGroupAssignment.studentId }).from(studentClubGroupAssignment),
    from
      .select({ eventId: clubEvents.eventId, clubId: clubEvents.clubId, name: clubEvents.name, date: clubEvents.date })
      .from(clubEvents)
      .innerJoin(clubData, eq(clubData.clubId, clubEvents.clubId))
      .where(liveClub),
    from
      .select({
        timeId: clubEventTimes.timeId,
        eventId: clubEventTimes.eventId,
        label: clubEventTimes.label,
        startTime: clubEventTimes.startTime,
        endTime: clubEventTimes.endTime,
        location: clubEventTimes.location,
      })
      .from(clubEventTimes),
    from.select({ eventId: clubEventGroups.eventId, groupId: clubEventGroups.groupId }).from(clubEventGroups),
    from
      .select({
        eventId: clubEventAttendance.eventId,
        studentId: clubEventAttendance.studentId,
        status: clubEventAttendance.status,
        timeId: clubEventAttendance.timeId,
        method: clubEventAttendance.method,
        isWalkIn: clubEventAttendance.isWalkIn,
        markedAt: clubEventAttendance.markedAt,
      })
      .from(clubEventAttendance),
  ]);

  return {
    clubs: clubs.map((c) => ({ clubId: c.clubId, clubName: c.clubName ?? "" })),
    memberships: memberships.flatMap((m) =>
      m.clubId === null || m.studentId === null ? [] : [{ clubId: m.clubId, studentId: m.studentId, active: !!m.active, isExec: !!m.isExec }],
    ),
    groups: groups.flatMap((g) => (g.clubId === null ? [] : [{ groupId: g.groupId, clubId: g.clubId, groupName: g.groupName ?? "" }])),
    groupAssignments: groupAssignments.flatMap((a) => (a.groupId === null || a.studentId === null ? [] : [{ groupId: a.groupId, studentId: a.studentId }])),
    events,
    eventTimes,
    eventGroups,
    attendance: attendance.map((a) => ({ ...a, markedAt: a.markedAt.toISOString() })),
  };
};

type History = Awaited<ReturnType<typeof readHistory>>;

// Royals Outreach's history, made safe to merge: IDs only mean something within one app, so
// its IDs are negated (Royal Roll Call's are all positive), and its club names say where
// they are from. Null when it is not set up or could not be read.
const readOutreachHistory = async (): Promise<History | null> => {
  if (!outreachDb) return null;
  try {
    const h = await readHistory(outreachDb);
    const neg = (id: number) => -id;
    return {
      clubs: h.clubs.map((c) => ({ clubId: neg(c.clubId), clubName: `${c.clubName} (Royals Outreach)` })),
      memberships: h.memberships.map((m) => ({ ...m, clubId: neg(m.clubId) })),
      groups: h.groups.map((g) => ({ ...g, groupId: neg(g.groupId), clubId: neg(g.clubId) })),
      groupAssignments: h.groupAssignments.map((a) => ({ ...a, groupId: neg(a.groupId) })),
      events: h.events.map((e) => ({ ...e, eventId: neg(e.eventId), clubId: neg(e.clubId) })),
      eventTimes: h.eventTimes.map((t) => ({ ...t, timeId: neg(t.timeId), eventId: neg(t.eventId) })),
      eventGroups: h.eventGroups.map((g) => ({ eventId: neg(g.eventId), groupId: neg(g.groupId) })),
      attendance: h.attendance.map((a) => ({ ...a, eventId: neg(a.eventId), timeId: a.timeId === null ? null : neg(a.timeId) })),
    };
  } catch (err) {
    console.error("Could not read Royals Outreach history", err);
    return null;
  }
};

// With includeOutreach, Royals Outreach's clubs, members, groups, events and attendance are
// merged in. Staff, invites and exec roles are always Royal Roll Call's only.
export const getReportData = async ({ includeOutreach = false } = {}): Promise<ReportData> => {
  await assertUser("admin");
  const now = new Date();

  const [own, outreach, students, staff, staffAssignments, invites, roles, rolePerms, roleAssignments] = await Promise.all([
    readHistory(db),
    includeOutreach ? readOutreachHistory() : Promise.resolve(null),
    getAllStudents(),
    db
      .select({
        staffId: staffUserData.staffId,
        fName: staffUserData.fName,
        lName: staffUserData.lName,
        email: staffUserData.email,
        authType: staffUserData.authType,
        schoolStaffId: staffUserData.schoolStaffId,
      })
      .from(staffUserData),
    db
      .select({ clubId: clubStaffAssignment.clubId, staffId: clubStaffAssignment.staffId })
      .from(clubStaffAssignment)
      .innerJoin(clubData, eq(clubData.clubId, clubStaffAssignment.clubId))
      .where(liveClub),
    db
      .select({ clubId: staffInvites.clubId, email: staffInvites.email, createdAt: staffInvites.createdAt, expiresAt: staffInvites.expiresAt })
      .from(staffInvites)
      .innerJoin(clubData, eq(clubData.clubId, staffInvites.clubId))
      .where(and(liveClub, isNull(staffInvites.acceptedAt), isNull(staffInvites.revokedAt), gt(staffInvites.expiresAt, now))),
    db
      .select({ roleId: roleData.roleId, clubId: roleData.clubId, roleName: roleData.roleName })
      .from(roleData)
      .innerJoin(clubData, eq(clubData.clubId, roleData.clubId))
      .where(liveClub),
    db
      .select({ roleId: rolePermissions.roleId, key: permissionsList.permissionKey })
      .from(rolePermissions)
      .innerJoin(permissionsList, eq(permissionsList.permissionId, rolePermissions.permissionId)),
    db
      .select({ roleId: studentRoleAssignment.roleId, clubId: studentRoleAssignment.clubId, studentId: studentRoleAssignment.studentId })
      .from(studentRoleAssignment),
  ]);

  const permsByRole = new Map<number, string[]>();
  for (const p of rolePerms) {
    if (p.roleId === null || !p.key) continue;
    permsByRole.set(p.roleId, [...(permsByRole.get(p.roleId) ?? []), p.key]);
  }

  const history: History = outreach
    ? {
        clubs: [...own.clubs, ...outreach.clubs],
        memberships: [...own.memberships, ...outreach.memberships],
        groups: [...own.groups, ...outreach.groups],
        groupAssignments: [...own.groupAssignments, ...outreach.groupAssignments],
        events: [...own.events, ...outreach.events],
        eventTimes: [...own.eventTimes, ...outreach.eventTimes],
        eventGroups: [...own.eventGroups, ...outreach.eventGroups],
        attendance: [...own.attendance, ...outreach.attendance],
      }
    : own;

  return {
    today: schoolToday(),
    outreachIncluded: outreach !== null,
    ...history,
    clubs: history.clubs.sort((a, b) => a.clubName.localeCompare(b.clubName)),
    students: students.map((s) => ({
      studentId: s.studentId,
      fName: s.fName,
      lName: s.lName,
      email: s.email,
      gradClass: s.gradClass,
      active: s.active,
    })),
    staff: staff.map((s) => ({
      staffId: s.staffId,
      fName: s.fName ?? "",
      lName: s.lName ?? "",
      email: s.email,
      type: s.authType === "external" ? "External" : "HSE",
      schoolStaffId: s.schoolStaffId,
    })),
    staffAssignments: staffAssignments.flatMap((a) => (a.clubId === null || a.staffId === null ? [] : [{ clubId: a.clubId, staffId: a.staffId }])),
    pendingInvites: invites.map((i) => ({
      clubId: i.clubId,
      email: i.email,
      invitedAt: i.createdAt.toISOString(),
      expiresAt: i.expiresAt.toISOString(),
    })),
    roles: roles.flatMap((r) =>
      r.clubId === null ? [] : [{ roleId: r.roleId, clubId: r.clubId, roleName: r.roleName ?? "", permissions: permsByRole.get(r.roleId) ?? [] }],
    ),
    roleAssignments: roleAssignments.flatMap((a) =>
      a.roleId === null || a.clubId === null || a.studentId === null ? [] : [{ roleId: a.roleId, clubId: a.clubId, studentId: a.studentId }],
    ),
  };
};

/** Every table in the database (minus secrets), plus hse-ssot's students, one sheet each. */
export const getAllTables = async (): Promise<TableDump[]> => {
  await assertUser("admin");
  // The schema module also exports relations, which are not tables
  const tables = (Object.values(schema).filter((value) => isTable(value)) as unknown as PgTable[]).filter(
    (table) => !SECRET_TABLES.has(getTableName(table)),
  );

  const [dumps, students] = await Promise.all([
    Promise.all(
      tables.map(async (table) => {
        const columns = Object.entries(getTableColumns(table)).filter(([, column]) => !SECRET_COLUMNS.has(column.name));
        const rows = (await db.select().from(table)) as Record<string, unknown>[];
        return {
          name: getTableName(table),
          headers: columns.map(([, column]) => column.name),
          rows: rows.map((row) => columns.map(([key]) => toCell(row[key]))),
        };
      }),
    ),
    getAllStudents(),
  ]);

  // Students live in hse-ssot, so they are added as their own sheet
  const studentDump: TableDump = {
    name: "students",
    headers: ["student_id", "f_name", "l_name", "email", "grad_class", "active", "source"],
    rows: students.map((s) => [s.studentId, s.fName, s.lName, s.email, s.gradClass, s.active, s.source]),
  };
  return [studentDump, ...dumps];
};
