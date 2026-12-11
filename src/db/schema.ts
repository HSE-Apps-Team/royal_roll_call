import { pgTable, integer, text, boolean, date, time, timestamp, uniqueIndex, index, check } from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

// Royal Roll Call: club rosters, member groups, exec roles and required-event attendance.
// (Forked from Royals Outreach with every service-hour table removed.)

// ============================================================
//  USERS
// ============================================================

// Students and admins are not stored here. They live in the shared hse-ssot database (see
// src/lib/ssot.ts), and every student_id column below holds an hse-ssot student ID as an integer.
// There is no foreign key to another database, so app code checks those IDs instead
// (checkCurrentStudents in src/lib/ssot.ts) before inserting rows.

// ---------------- staff_user_data ----------------
// Two kinds of staff share this table (see src/lib/auth/currentUser.ts):
//  - microsoft: HSE staff (@hse.k12.in.us) who sign in with Microsoft. Any HSE staff member can
//    sign in without a row here; the row is made the first time they assign themselves to a club,
//    when they enter their school staff ID once (school_staff_id).
//  - external:  coaches and other non-HSE staff who sign in with an email and password. Their
//    row is made when they accept an invite from an HSE staff member (staff_invites).
// Emails are stored lowercase and matched case-insensitively against the login email, so the
// lower(email) unique index makes that a DB guarantee.
export const staffUserData = pgTable("staff_user_data", {
  staffId:       integer("staff_id").primaryKey().generatedAlwaysAsIdentity(),
  email:         text("email").notNull(),
  fName:         text("f_name"),
  lName:         text("l_name"),
  authType:      text("auth_type").notNull().default("microsoft"),
  // HSE staff ID, entered once on first self-assignment. Null for external staff.
  schoolStaffId: text("school_staff_id"),
  // scrypt hash (src/lib/auth/password.ts). Only external staff have one.
  passwordHash:  text("password_hash"),
  createdAt:     timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt:   timestamp("last_login_at", { withTimezone: true }),
  // Password sign-in lockout (external staff): 10 wrong passwords in a row locks for 15 minutes.
  failedLogins:  integer("failed_logins").notNull().default(0),
  lockedUntil:   timestamp("locked_until", { withTimezone: true }),
}, (t) => ({
  emailLowerUnique: uniqueIndex("staff_user_data_email_lower_unique").on(sql`lower(${t.email})`),
  authTypeCheck:    check("staff_user_data_auth_type_check", sql`${t.authType} in ('microsoft', 'external')`),
  externalHasPassword: check(
    "staff_user_data_external_password_check",
    sql`${t.authType} <> 'external' or ${t.passwordHash} is not null`,
  ),
}));

// ---------------- staff_invites ----------------
// An HSE staff member assigned to a club adds an external person by email. If that email has no
// staff_user_data row yet, an invite is emailed; the link (/invite?token=…) asks for first name,
// last name and a password, then makes the staff row and assigns them to every club they were
// invited to. Only a SHA-256 hash of the token is stored.
export const staffInvites = pgTable("staff_invites", {
  inviteId:   integer("invite_id").primaryKey().generatedAlwaysAsIdentity(),
  email:      text("email").notNull(),
  clubId:     integer("club_id").notNull().references(() => clubData.clubId),
  tokenHash:  text("token_hash").notNull(),
  invitedBy:  integer("invited_by").references(() => staffUserData.staffId, { onDelete: "set null" }),
  createdAt:  timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt:  timestamp("expires_at", { withTimezone: true }).notNull(),
  // Set when accepted, or when the invite is withdrawn (revokedAt) so the link stops working.
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  revokedAt:  timestamp("revoked_at", { withTimezone: true }),
}, (t) => ({
  tokenUnique: uniqueIndex("staff_invites_token_hash_unique").on(t.tokenHash),
  emailIdx:    index("staff_invites_email_idx").on(sql`lower(${t.email})`),
}));

// ---------------- password_resets ----------------
// "Forgot password" links for external staff. One-time, short-lived; only the token hash is stored.
export const passwordResets = pgTable("password_resets", {
  resetId:   integer("reset_id").primaryKey().generatedAlwaysAsIdentity(),
  staffId:   integer("staff_id").notNull().references(() => staffUserData.staffId, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt:    timestamp("used_at", { withTimezone: true }),
}, (t) => ({
  tokenUnique: uniqueIndex("password_resets_token_hash_unique").on(t.tokenHash),
}));

// ============================================================
//  CLUBS
// ============================================================

// ---------------- club_data ----------------
export const clubData = pgTable("club_data", {
  clubId:         integer("club_id").primaryKey().generatedAlwaysAsIdentity(),
  clubName:       text("club_name"),
  clubLogoFileId: text("club_logo_file_id"),
  // Deleting a club sets this, so attendance history keeps the club name. Deleted clubs are
  // hidden from every list and their panel 404s.
  isDeleted:      boolean("is_deleted").notNull().default(false),
});

// ---------------- student_club_membership ----------------
export const studentClubMembership = pgTable("student_club_membership", {
  num:       integer("num").primaryKey().generatedAlwaysAsIdentity(),
  clubId:    integer("club_id").references(() => clubData.clubId),
  studentId: integer("student_id"),
  membership_status:    boolean("membership_status"),
  is_exec:    boolean("is_exec"),
});

// ---------------- club_staff_assignment ----------------
export const clubStaffAssignment = pgTable("club_staff_assignment", {
  num:     integer("num").primaryKey().generatedAlwaysAsIdentity(),
  clubId:  integer("club_id").references(() => clubData.clubId),
  staffId: integer("staff_id").references(() => staffUserData.staffId),
}, (t) => ({
  clubStaffUnique: uniqueIndex("club_staff_assignment_club_staff_unique").on(t.clubId, t.staffId),
}));

// ============================================================
//  MEMBER GROUPS
// ============================================================

// ---------------- club_member_groups ----------------
export const clubMemberGroups = pgTable("club_member_groups", {
  groupId:   integer("group_id").primaryKey().generatedAlwaysAsIdentity(),
  clubId:    integer("club_id").references(() => clubData.clubId),
  groupName: text("group_name"),
});

// ---------------- student_club_group_assignment ----------------
export const studentClubGroupAssignment = pgTable("student_club_group_assignment", {
  num:       integer("num").primaryKey().generatedAlwaysAsIdentity(),
  studentId: integer("student_id"),
  groupId:   integer("group_id").references(() => clubMemberGroups.groupId),
});

// ============================================================
//  ROLES & PERMISSIONS
// ============================================================

// Club exec roles. Staff build roles on the club's Exec And Roles page; each role has permissions
// (keys from src/lib/clubPermissions.ts) and a student with a role is a club exec
// (student_club_membership.is_exec is kept in step). Execs see the panel sections their role allows.

// ---------------- permissions_list ----------------
export const permissionsList = pgTable("permissions_list", {
  permissionId:       integer("permission_id").primaryKey().generatedAlwaysAsIdentity(),
  permissionKey:      text("permission_key"),
  description:        text("description"),
  permissionCategory: text("permission_category"),
}, (t) => ({
  permissionKeyUnique: uniqueIndex("permissions_list_permission_key_unique").on(t.permissionKey),
}));

// ---------------- role_data ----------------
export const roleData = pgTable("role_data", {
  roleId:   integer("role_id").primaryKey().generatedAlwaysAsIdentity(),
  clubId:   integer("club_id").references(() => clubData.clubId),
  roleName: text("role_name"),
});

// ---------------- role_permissions ----------------
export const rolePermissions = pgTable("role_permissions", {
  num:          integer("num").primaryKey().generatedAlwaysAsIdentity(),
  roleId:       integer("role_id").references(() => roleData.roleId),
  permissionId: integer("permission_id").references(() => permissionsList.permissionId),
});

// ---------------- student_role_assignment ----------------
export const studentRoleAssignment = pgTable("student_role_assignment", {
  num:       integer("num").primaryKey().generatedAlwaysAsIdentity(),
  studentId: integer("student_id"),
  clubId:    integer("club_id").references(() => clubData.clubId),
  roleId:    integer("role_id").references(() => roleData.roleId),
}, (t) => ({
  // One exec role per student per club
  clubStudentUnique: uniqueIndex("student_role_assignment_club_student_unique").on(t.clubId, t.studentId),
}));

// ============================================================
//  EVENTS
// ============================================================

// Required club meetings. An event is assigned to member groups, and the expected roster is
// worked out when it is read (everyone in those groups), so a student who changes groups after
// the event is created still shows up in the right events. Only marked students get a row in
// club_event_attendance.

// ---------------- club_events ----------------
export const clubEvents = pgTable("club_events", {
  eventId:     integer("event_id").primaryKey().generatedAlwaysAsIdentity(),
  clubId:      integer("club_id").notNull().references(() => clubData.clubId),
  name:        text("name").notNull(),
  description: text("description"),
  date:        date("date").notNull(),
});

// ---------------- club_event_times ----------------
// One event can be held more than once on its date (before and after school). The times share
// one attendance record, so a member only needs to come to one of them. Every event has at least one.
export const clubEventTimes = pgTable("club_event_times", {
  timeId:    integer("time_id").primaryKey().generatedAlwaysAsIdentity(),
  eventId:   integer("event_id").notNull().references(() => clubEvents.eventId, { onDelete: "cascade" }),
  label:     text("label"),
  startTime: time("start_time").notNull(),
  endTime:   time("end_time").notNull(),
  location:  text("location").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => ({
  endAfterStart: check("club_event_times_end_after_start", sql`${t.endTime} > ${t.startTime}`),
}));

// ---------------- club_event_groups ----------------
// Deleting a member group removes it from its events; the events and their attendance stay.
export const clubEventGroups = pgTable("club_event_groups", {
  num:     integer("num").primaryKey().generatedAlwaysAsIdentity(),
  eventId: integer("event_id").notNull().references(() => clubEvents.eventId, { onDelete: "cascade" }),
  groupId: integer("group_id").notNull().references(() => clubMemberGroups.groupId, { onDelete: "cascade" }),
}, (t) => ({
  eventGroupUnique: uniqueIndex("club_event_groups_event_group_unique").on(t.eventId, t.groupId),
}));

// ---------------- club_event_attendance ----------------
// One row per marked student, so marking is an upsert on (event_id, student_id). A student with
// no row is Not Marked. time_id is the time they came to (Present and Late only).
export const clubEventAttendance = pgTable("club_event_attendance", {
  num:       integer("num").primaryKey().generatedAlwaysAsIdentity(),
  eventId:   integer("event_id").notNull().references(() => clubEvents.eventId, { onDelete: "cascade" }),
  studentId: integer("student_id").notNull(),
  status:    text("status").notNull(),
  timeId:    integer("time_id").references(() => clubEventTimes.timeId, { onDelete: "set null" }),
  method:    text("method").notNull(),
  // A club member outside the event's groups whom an exec chose to add.
  isWalkIn:  boolean("is_walk_in").notNull().default(false),
  markedAt:  timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  eventStudentUnique: uniqueIndex("club_event_attendance_event_student_unique").on(t.eventId, t.studentId),
  statusCheck: check("club_event_attendance_status_check", sql`${t.status} in ('Present', 'Late', 'Excused', 'Absent')`),
  methodCheck: check("club_event_attendance_method_check", sql`${t.method} in ('Scanned', 'Search', 'Manual')`),
}));

// ============================================================
//  RELATIONS
// ============================================================

export const staffRelations = relations(staffUserData, ({ many }) => ({
  clubs: many(clubStaffAssignment),
}));

export const staffInviteRelations = relations(staffInvites, ({ one }) => ({
  club: one(clubData, {
    fields:     [staffInvites.clubId],
    references: [clubData.clubId],
  }),
}));

export const clubRelations = relations(clubData, ({ many }) => ({
  memberships: many(studentClubMembership),
  staff:       many(clubStaffAssignment),
  invites:     many(staffInvites),
  groups:      many(clubMemberGroups),
  roles:       many(roleData),
  events:      many(clubEvents),
}));

export const studentClubMembershipRelations = relations(studentClubMembership, ({ one }) => ({
  club:    one(clubData, {
    fields:     [studentClubMembership.clubId],
    references: [clubData.clubId],
  }),
}));

export const clubStaffAssignmentRelations = relations(clubStaffAssignment, ({ one }) => ({
  club:  one(clubData, {
    fields:     [clubStaffAssignment.clubId],
    references: [clubData.clubId],
  }),
  staff: one(staffUserData, {
    fields:     [clubStaffAssignment.staffId],
    references: [staffUserData.staffId],
  }),
}));

export const clubMemberGroupRelations = relations(clubMemberGroups, ({ one, many }) => ({
  club:     one(clubData, {
    fields:     [clubMemberGroups.clubId],
    references: [clubData.clubId],
  }),
  students: many(studentClubGroupAssignment),
  events:   many(clubEventGroups),
}));

export const studentClubGroupAssignmentRelations = relations(studentClubGroupAssignment, ({ one }) => ({
  group:   one(clubMemberGroups, {
    fields:     [studentClubGroupAssignment.groupId],
    references: [clubMemberGroups.groupId],
  }),
}));

export const permissionRelations = relations(permissionsList, ({ many }) => ({
  roles: many(rolePermissions),
}));

export const roleRelations = relations(roleData, ({ one, many }) => ({
  club:        one(clubData, {
    fields:     [roleData.clubId],
    references: [clubData.clubId],
  }),
  permissions: many(rolePermissions),
  students:    many(studentRoleAssignment),
}));

export const rolePermissionRelations = relations(rolePermissions, ({ one }) => ({
  role:       one(roleData, {
    fields:     [rolePermissions.roleId],
    references: [roleData.roleId],
  }),
  permission: one(permissionsList, {
    fields:     [rolePermissions.permissionId],
    references: [permissionsList.permissionId],
  }),
}));

export const studentRoleAssignmentRelations = relations(studentRoleAssignment, ({ one }) => ({
  club:    one(clubData, {
    fields:     [studentRoleAssignment.clubId],
    references: [clubData.clubId],
  }),
  role:    one(roleData, {
    fields:     [studentRoleAssignment.roleId],
    references: [roleData.roleId],
  }),
}));

export const clubEventRelations = relations(clubEvents, ({ one, many }) => ({
  club:       one(clubData, {
    fields:     [clubEvents.clubId],
    references: [clubData.clubId],
  }),
  times:      many(clubEventTimes),
  groups:     many(clubEventGroups),
  attendance: many(clubEventAttendance),
}));

export const clubEventTimeRelations = relations(clubEventTimes, ({ one, many }) => ({
  event:      one(clubEvents, {
    fields:     [clubEventTimes.eventId],
    references: [clubEvents.eventId],
  }),
  attendance: many(clubEventAttendance),
}));

export const clubEventGroupRelations = relations(clubEventGroups, ({ one }) => ({
  event: one(clubEvents, {
    fields:     [clubEventGroups.eventId],
    references: [clubEvents.eventId],
  }),
  group: one(clubMemberGroups, {
    fields:     [clubEventGroups.groupId],
    references: [clubMemberGroups.groupId],
  }),
}));

export const clubEventAttendanceRelations = relations(clubEventAttendance, ({ one }) => ({
  event:   one(clubEvents, {
    fields:     [clubEventAttendance.eventId],
    references: [clubEvents.eventId],
  }),
  time:    one(clubEventTimes, {
    fields:     [clubEventAttendance.timeId],
    references: [clubEventTimes.timeId],
  }),
}));
