import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

// Direct database access for the e2e tests: setting up the state a test starts from, and checking
// what the app saved. Only touches clubs whose name starts with TEST_PREFIX, and never writes to
// hse-ssot (the shared student list), which it only reads.

dotenv.config({ path: ".env", quiet: true });

export const TEST_PREFIX = "PW ";

const appSql = neon(process.env.DATABASE_URL!);
const ssotSql = neon(process.env.SSOT_DATABASE_URL!);

export const q = <T = Record<string, unknown>>(text: string, params: unknown[] = []) =>
  appSql.query(text, params) as Promise<T[]>;

/** A club name that is unique per run and marked for cleanup. */
export const testName = (label: string) => `${TEST_PREFIX}${label} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

//--------------------------------------------------------------------------------------//
//                                       Students                                       //
//--------------------------------------------------------------------------------------//

export type SsotStudent = { studentId: number; fName: string; lName: string; email: string; gradClass: number };

/** The dev student account (src/lib/auth/devAccounts.ts). */
export const DEV_STUDENT_EMAIL = "sajjanit000@hsestudents.org";

let cache: SsotStudent[] | null = null;

/** Every active student with a unique first + last name, by ID, without the dev student. */
export async function activeStudents(): Promise<SsotStudent[]> {
  if (!cache) {
    const rows = (await ssotSql.query(
      `select student_id, f_name, l_name, email, grad_year from student_data
       where active and lower(f_name || ' ' || l_name) in (
         select lower(f_name || ' ' || l_name) from student_data group by 1 having count(*) = 1)
       order by student_id`,
    )) as { student_id: string; f_name: string; l_name: string; email: string; grad_year: number }[];
    cache = rows
      .filter((r) => r.email !== DEV_STUDENT_EMAIL)
      .map((r) => ({ studentId: Number(r.student_id), fName: r.f_name, lName: r.l_name, email: r.email, gradClass: r.grad_year }));
  }
  return cache;
}

/** `count` students starting at `offset`, so test files can use different students. */
export async function students(offset: number, count: number): Promise<SsotStudent[]> {
  const all = await activeStudents();
  if (offset + count > all.length) throw new Error(`Only ${all.length} usable students in hse-ssot`);
  return all.slice(offset, offset + count);
}

export const ID_RANGES = { missing: 990001, leftSchool: 980001, added: 970001 };

export async function devStudent(): Promise<SsotStudent> {
  const [r] = (await ssotSql.query(`select student_id, f_name, l_name, email, grad_year from student_data where email = $1`, [
    DEV_STUDENT_EMAIL,
  ])) as { student_id: string; f_name: string; l_name: string; email: string; grad_year: number }[];
  return { studentId: Number(r.student_id), fName: r.f_name, lName: r.l_name, email: r.email, gradClass: r.grad_year };
}

/**
 * An ID that hse-ssot does not have. Tests that create students start from their own range
 * (see ID_RANGES), so a test that needs a missing ID never races one that adds that ID.
 */
export async function unusedStudentId(from = ID_RANGES.missing): Promise<number> {
  const taken = new Set(
    ((await ssotSql.query(`select student_id from student_data`)) as { student_id: string }[]).map((r) => Number(r.student_id)),
  );
  for (let id = from; ; id++) if (!taken.has(id)) return id;
}

//--------------------------------------------------------------------------------------//
//                                        Setup                                         //
//--------------------------------------------------------------------------------------//

export async function createClub(label: string): Promise<{ clubId: number; clubName: string }> {
  const clubName = testName(label);
  const [row] = await q<{ club_id: number }>(`insert into club_data (club_name) values ($1) returning club_id`, [clubName]);
  return { clubId: row.club_id, clubName };
}

export async function addMembers(clubId: number, ids: number[], opts: { active?: boolean } = {}) {
  for (const id of ids) {
    await q(`insert into student_club_membership (club_id, student_id, membership_status, is_exec) values ($1, $2, $3, false)`, [
      clubId,
      id,
      opts.active ?? true,
    ]);
  }
}

export async function createGroup(clubId: number, name: string, studentIds: number[] = []): Promise<number> {
  const [row] = await q<{ group_id: number }>(
    `insert into club_member_groups (club_id, group_name) values ($1, $2) returning group_id`,
    [clubId, name],
  );
  for (const id of studentIds) {
    await q(`insert into student_club_group_assignment (student_id, group_id) values ($1, $2)`, [id, row.group_id]);
  }
  return row.group_id;
}

export type TimeSpec = { label?: string; start: string; end: string; location: string };

export async function createEvent(
  clubId: number,
  opts: { name: string; date: string; groupIds: number[]; times?: TimeSpec[]; description?: string },
): Promise<{ eventId: number; timeIds: number[] }> {
  const [ev] = await q<{ event_id: number }>(
    `insert into club_events (club_id, name, description, date) values ($1, $2, $3, $4) returning event_id`,
    [clubId, opts.name, opts.description ?? null, opts.date],
  );
  const times = opts.times ?? [{ start: "15:00", end: "16:00", location: "Room 101" }];
  const timeIds: number[] = [];
  for (const [i, t] of times.entries()) {
    const [row] = await q<{ time_id: number }>(
      `insert into club_event_times (event_id, label, start_time, end_time, location, sort_order)
       values ($1, $2, $3, $4, $5, $6) returning time_id`,
      [ev.event_id, t.label ?? null, t.start, t.end, t.location, i],
    );
    timeIds.push(row.time_id);
  }
  for (const g of opts.groupIds) await q(`insert into club_event_groups (event_id, group_id) values ($1, $2)`, [ev.event_id, g]);
  return { eventId: ev.event_id, timeIds };
}

export async function markAttendance(eventId: number, studentId: number, status: string, timeId: number | null = null) {
  await q(
    `insert into club_event_attendance (event_id, student_id, status, time_id, method, is_walk_in) values ($1, $2, $3, $4, 'Manual', false)`,
    [eventId, studentId, status, timeId],
  );
}

/** Gives the dev staff member (Iroh) or another staff row a club. */
export async function assignStaff(clubId: number, email: string) {
  const [staff] = await q<{ staff_id: number }>(`select staff_id from staff_user_data where lower(email) = lower($1)`, [email]);
  if (!staff) throw new Error(`No staff row for ${email}`);
  await q(`insert into club_staff_assignment (club_id, staff_id) values ($1, $2) on conflict do nothing`, [clubId, staff.staff_id]);
}

/** Makes a role with permissions and gives it to students (who become execs), as saveClubRoles does. */
export async function createRole(clubId: number, name: string, permissionKeys: string[], studentIds: number[]) {
  const [role] = await q<{ role_id: number }>(`insert into role_data (club_id, role_name) values ($1, $2) returning role_id`, [
    clubId,
    name,
  ]);
  for (const key of permissionKeys) {
    await q(
      `insert into role_permissions (role_id, permission_id) select $1, permission_id from permissions_list where permission_key = $2`,
      [role.role_id, key],
    );
  }
  for (const id of studentIds) {
    await q(`insert into student_role_assignment (student_id, club_id, role_id) values ($1, $2, $3)`, [id, clubId, role.role_id]);
    await q(`update student_club_membership set is_exec = true where club_id = $1 and student_id = $2`, [clubId, id]);
  }
  return role.role_id;
}

//--------------------------------------------------------------------------------------//
//                                       Cleanup                                        //
//--------------------------------------------------------------------------------------//

/** Hard-deletes every test club (name starting with TEST_PREFIX) and everything in it. */
export async function deleteTestClubs() {
  const clubs = await q<{ club_id: number }>(`select club_id from club_data where club_name like $1`, [`${TEST_PREFIX}%`]);
  const ids = clubs.map((c) => c.club_id);
  if (ids.length === 0) return 0;

  const events = `(select event_id from club_events where club_id = any($1))`;
  const groups = `(select group_id from club_member_groups where club_id = any($1))`;
  const roles = `(select role_id from role_data where club_id = any($1))`;
  for (const statement of [
    `delete from club_event_attendance where event_id in ${events}`,
    `delete from club_event_groups where event_id in ${events}`,
    `delete from club_event_times where event_id in ${events}`,
    `delete from club_events where club_id = any($1)`,
    `delete from student_role_assignment where club_id = any($1)`,
    `delete from role_permissions where role_id in ${roles}`,
    `delete from role_data where club_id = any($1)`,
    `delete from student_club_group_assignment where group_id in ${groups}`,
    `delete from club_member_groups where club_id = any($1)`,
    `delete from student_club_membership where club_id = any($1)`,
    `delete from club_staff_assignment where club_id = any($1)`,
    `delete from staff_invites where club_id = any($1)`,
    `delete from club_data where club_id = any($1)`,
  ]) {
    await q(statement, [ids]);
  }
  return ids.length;
}

//--------------------------------------------------------------------------------------//
//                                        Dates                                         //
//--------------------------------------------------------------------------------------//

/** The school's date (Indiana), as the app computes it, plus `days`. */
export function schoolDate(days = 0): string {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Indiana/Indianapolis" });
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

//--------------------------------------------------------------------------------------//
//                         Student list (hse-ssot) test students                        //
//--------------------------------------------------------------------------------------//
// The app's hse-ssot account can add students and change only `active`; it can't delete. So
// students a test adds are retired (made inactive) afterwards instead of deleted. They use
// unused IDs from their own ranges (ID_RANGES) and "Pw" names, so they're easy to spot.

/** A student the tests may change: inserted straight into hse-ssot, inactive (they "left school"). */
export async function createLeftSchoolStudent(): Promise<SsotStudent> {
  const studentId = await unusedStudentId(ID_RANGES.leftSchool);
  const tag = Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6);
  const s: SsotStudent = {
    studentId,
    fName: "Pw",
    lName: `Left${tag[0].toUpperCase()}${tag.slice(1)}`,
    email: `pw.left.${studentId}@hsestudents.org`,
    gradClass: new Date().getFullYear() + 1,
  };
  await ssotSql.query(
    `insert into student_data (student_id, f_name, l_name, email, grad_year, active, source, added_by)
     values ($1, $2, $3, $4, $5, false, 'manual', 'playwright e2e')`,
    [String(studentId).padStart(6, "0"), s.fName, s.lName, s.email, s.gradClass],
  );
  return s;
}

/** The student's hse-ssot row (null when there isn't one). */
export async function ssotStudent(studentId: number) {
  const [row] = (await ssotSql.query(
    `select student_id, f_name, l_name, email, grad_year, active, source, added_by from student_data where student_id = $1`,
    [String(studentId).padStart(6, "0")],
  )) as { student_id: string; f_name: string; l_name: string; email: string; grad_year: number; active: boolean; source: string; added_by: string | null }[];
  return row ?? null;
}

/** hse-ssot's change log for a student, oldest first. */
export const ssotChanges = async (studentId: number) =>
  (await ssotSql.query(`select action, changed_by, app from student_changes where student_id = $1 order by changed_at`, [
    String(studentId).padStart(6, "0"),
  ])) as { action: string; changed_by: string; app: string }[];

/** Takes a test student back off the current student list (hse-ssot can't delete). */
export async function retireStudent(studentId: number) {
  await ssotSql.query(`update student_data set active = false where student_id = $1`, [String(studentId).padStart(6, "0")]);
}
