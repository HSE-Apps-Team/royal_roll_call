import type { ReportData, ReportStudent, TableDump } from "@/actions/reports";
import type { SheetCell, SheetData } from "@/lib/excel";
import { PERMISSIONS } from "@/lib/clubPermissions";
import { formatTimeRange } from "@/lib/formatTime";
import { percent } from "@/lib/percent";
import { fullName } from "@/lib/personName";

// The admin Reports page's one-click exports (src/app/admin/reports). Each builds its sheets
// from getReportData() in the browser. "Attendance Rate" counts Present and Late out of everyone
// marked, the same as the club panel.

export type QuickReport = {
  name: string;
  desc: string;
  icon: string;
  /** "tables" is Export All Tables; everything else is built from getReportData(). */
  source: "data" | "tables";
};

export const QUICK_REPORTS: { name: string; items: QuickReport[] }[] = [
  {
    name: "Totals",
    items: [
      { name: "School Summary", desc: "Clubs, members, staff, events and check ins", icon: "bar-chart", source: "data" },
      { name: "Club Totals", desc: "Members, staff, events and attendance per club", icon: "people", source: "data" },
    ],
  },
  {
    name: "Attendance",
    items: [
      { name: "Attendance By Event", desc: "Present, late, excused and absent per event", icon: "calendar-check", source: "data" },
      { name: "Attendance By Student", desc: "Each student's attendance across their clubs", icon: "person-lines-fill", source: "data" },
      { name: "Attendance Log", desc: "Every attendance mark, one row each", icon: "list-check", source: "data" },
    ],
  },
  {
    name: "People And Clubs",
    items: [
      { name: "Student Involvement", desc: "Club memberships, groups and exec roles", icon: "diagram-3", source: "data" },
      { name: "Student Exec Roles", desc: "Students holding exec roles and what they allow", icon: "person-badge", source: "data" },
      { name: "Staff Assignments", desc: "Staff and coaches assigned to each club", icon: "person-workspace", source: "data" },
      { name: "Member Groups", desc: "Each club's groups and who is in them", icon: "collection", source: "data" },
    ],
  },
  {
    name: "Full Data",
    items: [{ name: "Export All Tables", desc: "Every table in the database", icon: "database", source: "tables" }],
  },
];

//--------------------------------------------------------------------------------------//
//                                   Other Functions                                    //
//--------------------------------------------------------------------------------------//

const STATUSES = ["Present", "Late", "Excused", "Absent"] as const;

type Tally = Record<(typeof STATUSES)[number], number> & { marked: number };

const emptyTally = (): Tally => ({ Present: 0, Late: 0, Excused: 0, Absent: 0, marked: 0 });

const add = (tally: Tally, status: string) => {
  if ((STATUSES as readonly string[]).includes(status)) tally[status as (typeof STATUSES)[number]]++;
  tally.marked++;
};

const rate = (t: Tally) => (t.marked ? `${percent(t.Present + t.Late, t.marked)}%` : "");

const tallyCells = (t: Tally): SheetCell[] => [t.Present, t.Late, t.Excused, t.Absent, t.marked, rate(t)];
const TALLY_HEADERS = ["Present", "Late", "Excused", "Absent", "Total Marked", "Attendance Rate"];

const groupBy = <T, K>(items: T[], key: (item: T) => K) => {
  const map = new Map<K, T[]>();
  for (const item of items) map.set(key(item), [...(map.get(key(item)) ?? []), item]);
  return map;
};

const PERMISSION_NAMES = new Map(PERMISSIONS.map((p) => [p.key as string, p.name]));

/** Lookups shared by every report. */
function context(data: ReportData) {
  const students = new Map(data.students.map((s) => [s.studentId, s]));
  const clubs = new Map(data.clubs.map((c) => [c.clubId, c.clubName]));
  const staff = new Map(data.staff.map((s) => [s.staffId, s]));
  const events = new Map(data.events.map((e) => [e.eventId, e]));
  const groups = new Map(data.groups.map((g) => [g.groupId, g]));
  const roles = new Map(data.roles.map((r) => [r.roleId, r]));
  // Only events of clubs that still exist (getReportData already leaves deleted clubs out)
  const attendance = data.attendance.filter((a) => events.has(a.eventId));
  return { data, students, clubs, staff, events, groups, roles, attendance };
}

type Ctx = ReturnType<typeof context>;

const studentName = (s: ReportStudent | undefined) => (s ? fullName(s) : "Unknown Student");
const studentCells = (x: Ctx, id: number): SheetCell[] => {
  const s = x.students.get(id);
  return [id, s?.fName ?? "", s?.lName ?? "", s?.email ?? "", s?.gradClass ?? ""];
};
const STUDENT_HEADERS = ["Student ID", "First Name", "Last Name", "Email", "Grad Class"];

const byClubThen = <T extends { clubId: number }>(x: Ctx, rows: T[], then: (a: T, b: T) => number) =>
  [...rows].sort((a, b) => (x.clubs.get(a.clubId) ?? "").localeCompare(x.clubs.get(b.clubId) ?? "") || then(a, b));

//--------------------------------------------------------------------------------------//
//                                       Reports                                        //
//--------------------------------------------------------------------------------------//

function schoolSummary(x: Ctx): SheetData[] {
  const { data } = x;
  const active = data.memberships.filter((m) => m.active);
  const tally = emptyTally();
  for (const a of x.attendance) add(tally, a.status);
  const assignedStaff = new Set(data.staffAssignments.map((a) => a.staffId));
  const staffOf = (type: "HSE" | "External") => data.staff.filter((s) => s.type === type && assignedStaff.has(s.staffId)).length;

  const rows: [string, SheetCell][] = [
    ["Clubs", data.clubs.length],
    ["Students In A Club", new Set(active.map((m) => m.studentId)).size],
    ["Active Memberships", active.length],
    ["Club Execs", active.filter((m) => m.isExec).length],
    ["HSE Staff Assigned", staffOf("HSE")],
    ["Outside Staff Assigned", staffOf("External")],
    ["Pending Staff Invites", data.pendingInvites.length],
    ["Events", data.events.length],
    ["Events Held So Far", data.events.filter((e) => e.date <= data.today).length],
    ["Check Ins (Present Or Late)", tally.Present + tally.Late],
    ["Excused", tally.Excused],
    ["Absent", tally.Absent],
    ["Attendance Rate", rate(tally)],
  ];
  return [{ name: "School Summary", headers: ["Measure", "Value"], rows: rows.map(([k, v]) => [k, v]) }];
}

function clubTotals(x: Ctx): SheetData[] {
  const { data } = x;
  const tallies = new Map(data.clubs.map((c) => [c.clubId, emptyTally()]));
  for (const a of x.attendance) {
    const t = tallies.get(x.events.get(a.eventId)!.clubId);
    if (t) add(t, a.status);
  }
  const count = <T extends { clubId: number }>(rows: T[], clubId: number, keep: (r: T) => boolean = () => true) =>
    rows.filter((r) => r.clubId === clubId && keep(r)).length;

  return [
    {
      name: "Club Totals",
      headers: ["Club", "Members", "Execs", "Groups", "HSE Staff", "Outside Staff", "Events", ...TALLY_HEADERS],
      rows: data.clubs.map((c) => [
        c.clubName,
        count(data.memberships, c.clubId, (m) => m.active),
        count(data.memberships, c.clubId, (m) => m.active && m.isExec),
        count(data.groups, c.clubId),
        count(data.staffAssignments, c.clubId, (a) => x.staff.get(a.staffId)?.type === "HSE"),
        count(data.staffAssignments, c.clubId, (a) => x.staff.get(a.staffId)?.type === "External"),
        count(data.events, c.clubId),
        ...tallyCells(tallies.get(c.clubId)!),
      ]),
    },
  ];
}

function attendanceByEvent(x: Ctx): SheetData[] {
  const byEvent = groupBy(x.attendance, (a) => a.eventId);
  const groupsByEvent = groupBy(x.data.eventGroups, (g) => g.eventId);
  const events = byClubThen(x, x.data.events, (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  return [
    {
      name: "Attendance By Event",
      headers: ["Club", "Event", "Date", "Expected Groups", ...TALLY_HEADERS, "Walk Ins"],
      rows: events.map((e) => {
        const marks = byEvent.get(e.eventId) ?? [];
        const tally = emptyTally();
        for (const m of marks) add(tally, m.status);
        const expected = (groupsByEvent.get(e.eventId) ?? []).map((g) => x.groups.get(g.groupId)?.groupName ?? "").filter(Boolean);
        return [
          x.clubs.get(e.clubId) ?? "",
          e.name,
          e.date,
          expected.join(", ") || "Everyone",
          ...tallyCells(tally),
          marks.filter((m) => m.isWalkIn).length,
        ];
      }),
    },
  ];
}

function attendanceByStudent(x: Ctx): SheetData[] {
  const byStudent = groupBy(x.attendance, (a) => a.studentId);
  const clubsByStudent = groupBy(
    x.data.memberships.filter((m) => m.active),
    (m) => m.studentId,
  );
  const ids = [...new Set([...byStudent.keys(), ...clubsByStudent.keys()])].sort((a, b) =>
    studentName(x.students.get(a)).localeCompare(studentName(x.students.get(b))),
  );
  return [
    {
      name: "Attendance By Student",
      headers: [...STUDENT_HEADERS, "Clubs", ...TALLY_HEADERS],
      rows: ids.map((id) => {
        const tally = emptyTally();
        for (const m of byStudent.get(id) ?? []) add(tally, m.status);
        const clubs = (clubsByStudent.get(id) ?? []).map((m) => x.clubs.get(m.clubId) ?? "").sort();
        return [...studentCells(x, id), clubs.join(", "), ...tallyCells(tally)];
      }),
    },
  ];
}

function attendanceLog(x: Ctx): SheetData[] {
  const times = new Map(x.data.eventTimes.map((t) => [t.timeId, t]));
  const rows = [...x.attendance].sort((a, b) => {
    const ea = x.events.get(a.eventId)!;
    const eb = x.events.get(b.eventId)!;
    return eb.date.localeCompare(ea.date) || a.markedAt.localeCompare(b.markedAt);
  });
  return [
    {
      name: "Attendance Log",
      headers: ["Date", "Club", "Event", "Time", ...STUDENT_HEADERS, "Status", "Method", "Walk In", "Marked At"],
      rows: rows.map((a) => {
        const e = x.events.get(a.eventId)!;
        const t = a.timeId === null ? undefined : times.get(a.timeId);
        const time = t ? [t.label, formatTimeRange(t.startTime, t.endTime)].filter(Boolean).join(" · ") : "";
        return [
          e.date,
          x.clubs.get(e.clubId) ?? "",
          e.name,
          time,
          ...studentCells(x, a.studentId),
          a.status,
          a.method,
          a.isWalkIn ? "Yes" : "No",
          new Date(a.markedAt).toLocaleString("en-US"),
        ];
      }),
    },
  ];
}

function studentInvolvement(x: Ctx): SheetData[] {
  const { data } = x;
  const groupsOf = groupBy(data.groupAssignments, (a) => a.studentId);
  const roleOf = new Map(data.roleAssignments.map((a) => [`${a.clubId}:${a.studentId}`, x.roles.get(a.roleId)?.roleName ?? ""]));
  const rows = [...data.memberships].sort(
    (a, b) =>
      studentName(x.students.get(a.studentId)).localeCompare(studentName(x.students.get(b.studentId))) ||
      (x.clubs.get(a.clubId) ?? "").localeCompare(x.clubs.get(b.clubId) ?? ""),
  );
  return [
    {
      name: "Student Involvement",
      headers: [...STUDENT_HEADERS, "Club", "Membership", "Exec", "Exec Role", "Groups"],
      rows: rows.map((m) => {
        const groups = (groupsOf.get(m.studentId) ?? [])
          .map((g) => x.groups.get(g.groupId))
          .filter((g) => g?.clubId === m.clubId)
          .map((g) => g!.groupName);
        return [
          ...studentCells(x, m.studentId),
          x.clubs.get(m.clubId) ?? "",
          m.active ? "Active" : "Inactive",
          m.isExec ? "Yes" : "No",
          roleOf.get(`${m.clubId}:${m.studentId}`) ?? "",
          groups.join(", "),
        ];
      }),
    },
  ];
}

function studentExecRoles(x: Ctx): SheetData[] {
  const rows = byClubThen(x, x.data.roleAssignments, (a, b) =>
    studentName(x.students.get(a.studentId)).localeCompare(studentName(x.students.get(b.studentId))),
  ).filter((a) => x.clubs.has(a.clubId));
  return [
    {
      name: "Student Exec Roles",
      headers: ["Club", "Role", "What The Role Allows", ...STUDENT_HEADERS],
      rows: rows.map((a) => {
        const role = x.roles.get(a.roleId);
        const allows = (role?.permissions ?? []).map((k) => PERMISSION_NAMES.get(k) ?? k).join(", ");
        return [x.clubs.get(a.clubId) ?? "", role?.roleName ?? "", allows, ...studentCells(x, a.studentId)];
      }),
    },
  ];
}

function staffAssignments(x: Ctx): SheetData[] {
  const assigned = byClubThen(x, x.data.staffAssignments, (a, b) =>
    fullName(x.staff.get(a.staffId) ?? { fName: "", lName: "" }).localeCompare(fullName(x.staff.get(b.staffId) ?? { fName: "", lName: "" })),
  );
  const invites = byClubThen(x, x.data.pendingInvites, (a, b) => a.email.localeCompare(b.email));
  return [
    {
      name: "Staff Assignments",
      headers: ["Club", "Name", "Email", "Type", "HSE Staff ID", "Status"],
      rows: [
        ...assigned.map((a) => {
          const s = x.staff.get(a.staffId);
          return [x.clubs.get(a.clubId) ?? "", s ? fullName(s) : "", s?.email ?? "", s?.type ?? "", s?.schoolStaffId ?? "", "Assigned"];
        }),
        ...invites.map((i) => [
          x.clubs.get(i.clubId) ?? "",
          "",
          i.email,
          "External",
          "",
          `Invited ${new Date(i.invitedAt).toLocaleDateString("en-US")}, not accepted yet`,
        ]),
      ],
    },
  ];
}

function memberGroups(x: Ctx): SheetData[] {
  const members = groupBy(x.data.groupAssignments, (a) => a.groupId);
  const activeIn = new Set(x.data.memberships.filter((m) => m.active).map((m) => `${m.clubId}:${m.studentId}`));
  const groups = byClubThen(x, x.data.groups, (a, b) => a.groupName.localeCompare(b.groupName));
  const rows: SheetCell[][] = [];
  for (const g of groups) {
    const ids = (members.get(g.groupId) ?? []).map((a) => a.studentId).filter((id) => activeIn.has(`${g.clubId}:${id}`));
    if (ids.length === 0) rows.push([x.clubs.get(g.clubId) ?? "", g.groupName, 0, "", "", "", "", ""]);
    for (const id of ids) rows.push([x.clubs.get(g.clubId) ?? "", g.groupName, ids.length, ...studentCells(x, id)]);
  }
  return [{ name: "Member Groups", headers: ["Club", "Group", "Group Size", ...STUDENT_HEADERS], rows }];
}

const BUILDERS: Record<string, (x: Ctx) => SheetData[]> = {
  "School Summary": schoolSummary,
  "Club Totals": clubTotals,
  "Attendance By Event": attendanceByEvent,
  "Attendance By Student": attendanceByStudent,
  "Attendance Log": attendanceLog,
  "Student Involvement": studentInvolvement,
  "Student Exec Roles": studentExecRoles,
  "Staff Assignments": staffAssignments,
  "Member Groups": memberGroups,
};

/** The sheets for one of the data quick reports. */
export function buildQuickReport(name: string, data: ReportData): SheetData[] {
  const build = BUILDERS[name];
  if (!build) throw new Error(`Unknown report: ${name}`);
  return build(context(data));
}

/** Export All Tables: one sheet per table, alphabetical. */
export function tableSheets(tables: TableDump[]): SheetData[] {
  return tables.map((t) => ({ name: t.name, headers: t.headers, rows: t.rows })).sort((a, b) => a.name.localeCompare(b.name));
}
