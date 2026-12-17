import { test, expect, actAs, toast, fullName, expectNotFound, setChecked, statusButton } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Page } from "@playwright/test";

// Exec And Roles: building roles, giving them to members, and what a club exec (the dev student,
// acting on /club/* after /student) can then see and do.

const roleTab = (page: Page, name: string | RegExp) => page.getByRole("tablist", { name: "Exec roles" }).getByRole("tab", { name });
const area = (page: Page, name: string) => page.locator(".club-roles-area").filter({ hasText: name });
const saveBar = (page: Page) => page.getByRole("button", { name: "Save Changes" });

async function openRoles(page: Page, clubId: number) {
  await page.goto(`/club/${clubId}/roles`);
  await expect(page.getByRole("heading", { level: 1, name: "Exec And Roles" })).toBeVisible();
}

const isExec = async (clubId: number, studentId: number) =>
  (await db.q<{ is_exec: boolean }>(`select is_exec from student_club_membership where club_id = $1 and student_id = $2`, [clubId, studentId]))[0]
    ?.is_exec;

test("staff build a role, give it permissions and a member, and save", async ({ page }) => {
  await actAs(page, "admin");
  const club = await db.createClub("Roles");
  const [a, b] = await db.students(40, 2);
  await db.addMembers(club.clubId, [a.studentId, b.studentId]);
  await openRoles(page, club.clubId);
  await expect(page.getByText("No roles yet.")).toBeVisible();

  await page.getByRole("button", { name: "Add Role" }).click();
  await page.getByRole("textbox", { name: "Role Name" }).fill("President");
  // One permission: its switch is right on the area's row
  await setChecked(page.getByRole("switch", { name: "Manage Members" }), true);
  // Two levels: Manage Events brings Take Attendance along, and Take Attendance off takes it away
  await area(page, "Events").getByRole("button", { name: /Events/ }).click();
  await setChecked(page.getByRole("switch", { name: "Manage Events" }), true);
  await expect(page.getByRole("switch", { name: "Take Attendance" })).toBeChecked();
  await expect(area(page, "Events")).toContainText("Full Access");
  await setChecked(page.getByRole("switch", { name: "Take Attendance" }), false);
  await expect(page.getByRole("switch", { name: "Manage Events" })).not.toBeChecked();
  await expect(area(page, "Events")).toContainText("No Access");
  await setChecked(page.getByRole("switch", { name: "Take Attendance" }), true);
  await page.getByRole("combobox", { name: "Assign Student To This Role" }).selectOption(String(a.studentId));
  await expect(page.locator(".club-groups-result").filter({ hasText: fullName(a) })).toBeVisible();
  await expect(roleTab(page, /President/)).toContainText("2 Permissions · 1 Student");

  await saveBar(page).click();
  await expect(toast(page, "Exec roles saved.")).toBeVisible();
  expect(await isExec(club.clubId, a.studentId)).toBe(true);
  expect(await isExec(club.clubId, b.studentId)).toBe(false);
  const perms = await db.q<{ permission_key: string }>(
    `select permission_key from role_permissions join role_data using (role_id) join permissions_list using (permission_id)
     where club_id = $1 order by 1`,
    [club.clubId],
  );
  expect(perms.map((p) => p.permission_key)).toEqual(["manage_members", "take_attendance"]);

  // A member has only one role: the second role can't pick them
  await page.getByRole("button", { name: "Add Role" }).click();
  await expect(roleTab(page, /New Role/)).toHaveAttribute("aria-selected", "true");
  const options = page.getByRole("combobox", { name: "Assign Student To This Role" }).locator("option");
  await expect(options.filter({ hasText: fullName(a) })).toHaveCount(0);
  await expect(options.filter({ hasText: fullName(b) })).toHaveCount(1);

  // Duplicate and blank names are refused
  await page.getByRole("textbox", { name: "Role Name" }).fill("president");
  await saveBar(page).click();
  await expect(page.locator(".club-error")).toContainText("more than one role named president");
  await page.getByRole("textbox", { name: "Role Name" }).fill("  ");
  await saveBar(page).click();
  await expect(page.locator(".club-error")).toContainText("Every role needs a name.");
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("tablist", { name: "Exec roles" }).getByRole("tab")).toHaveCount(1);

  // Taking the role away and deleting it ends exec status
  await page.reload();
  await page.getByRole("button", { name: `Take the role from ${fullName(a)}` }).click();
  await page.getByRole("button", { name: "Delete Role" }).click();
  await saveBar(page).click();
  await expect(toast(page, "Exec roles saved.")).toBeVisible();
  expect(await isExec(club.clubId, a.studentId)).toBe(false);
  expect(await db.q(`select 1 from role_data where club_id = $1`, [club.clubId])).toHaveLength(0);
});

test("an exec only sees the sections their role allows", async ({ page }) => {
  const me = await db.devStudent();
  const club = await db.createClub("Exec Sections");
  await db.addMembers(club.clubId, [me.studentId]);
  await db.createRole(club.clubId, "Secretary", ["manage_members"], [me.studentId]);

  await page.goto("/student");
  await page.goto(`/club/${club.clubId}`);
  await expect(page.getByRole("heading", { level: 1, name: club.clubName })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("button", { name: "Manage Members" })).toBeVisible();
  for (const hidden of ["Club Config", "Member Groups", "Events", "Look Up Students", "Exec And Roles"]) {
    await expect(nav.getByRole("button", { name: hidden, exact: true })).toHaveCount(0);
  }
  await page.goto(`/club/${club.clubId}/members`);
  await expect(page.getByRole("heading", { level: 1, name: "Manage Members" })).toBeVisible();
  for (const path of ["config", "groups", "events", "lookup", "roles"]) {
    await expectNotFound(page, `/club/${club.clubId}/${path}`);
  }
});

test("take-attendance execs can mark attendance but not edit events; manage-events execs can", async ({ page }) => {
  const me = await db.devStudent();
  const club = await db.createClub("Exec Events");
  const [a] = await db.students(50, 1);
  await db.addMembers(club.clubId, [me.studentId, a.studentId]);
  const group = await db.createGroup(club.clubId, "Team", [a.studentId]);
  const { eventId } = await db.createEvent(club.clubId, { name: "Exec Meeting", date: db.schoolDate(0), groupIds: [group] });
  const roleId = await db.createRole(club.clubId, "Door", ["take_attendance"], [me.studentId]);

  await page.goto("/student");
  await page.goto(`/club/${club.clubId}/events`);
  await expect(page.getByRole("heading", { level: 1, name: "Events" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Create Event/ })).toHaveCount(0);

  await page.goto(`/club/${club.clubId}/events/${eventId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Exec Meeting" })).toBeVisible();
  await statusButton(page, fullName(a), "Present").click();
  await expect(statusButton(page, fullName(a), "Present")).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(async () => (await db.q<{ status: string }>(`select status from club_event_attendance where event_id = $1`, [eventId]))[0]?.status)
    .toBe("Present");
  await expect(page.getByRole("button", { name: "Edit Event" })).toHaveCount(0);

  // Give the role Manage Events
  await db.q(
    `insert into role_permissions (role_id, permission_id) select $1, permission_id from permissions_list where permission_key = 'manage_events'`,
    [roleId],
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Edit Event" })).toBeVisible();
  await page.goto(`/club/${club.clubId}/events`);
  await expect(page.getByRole("button", { name: /Create Event/ })).toBeVisible();
});

test("an exec who manages roles can only give out permissions they have", async ({ page }) => {
  const me = await db.devStudent();
  const club = await db.createClub("Exec Grants");
  const [a] = await db.students(55, 1);
  await db.addMembers(club.clubId, [me.studentId, a.studentId]);
  await db.createRole(club.clubId, "President", ["manage_roles", "manage_members"], [me.studentId]);

  await page.goto("/student");
  await openRoles(page, club.clubId);
  await expect(page.getByText("You can only give out permissions your own role has.")).toBeVisible();

  await page.getByRole("button", { name: "Add Role" }).click();
  await page.getByRole("textbox", { name: "Role Name" }).fill("Helper");
  await expect(page.getByRole("switch", { name: "Edit Club Config" })).toBeDisabled();
  await expect(area(page, "Events").getByRole("switch", { name: "Allow All" })).toBeDisabled();
  await setChecked(page.getByRole("switch", { name: "Manage Members" }), true);
  await page.getByRole("combobox", { name: "Assign Student To This Role" }).selectOption(String(a.studentId));
  await saveBar(page).click();
  await expect(toast(page, "Exec roles saved.")).toBeVisible();
  expect(await isExec(club.clubId, a.studentId)).toBe(true);
  // The exec kept their own role
  expect(await isExec(club.clubId, me.studentId)).toBe(true);
});

test("a role holder who was deactivated doesn't block saving roles", async ({ page }) => {
  await actAs(page, "admin");
  const club = await db.createClub("Inactive Exec");
  const [a, b] = await db.students(60, 2);
  await db.addMembers(club.clubId, [a.studentId, b.studentId]);
  await db.createRole(club.clubId, "Treasurer", ["take_attendance"], [a.studentId]);
  await db.createRole(club.clubId, "Secretary", ["take_attendance"], [b.studentId]);
  await db.q(`update student_club_membership set membership_status = false where club_id = $1 and student_id = $2`, [
    club.clubId,
    a.studentId,
  ]);

  await openRoles(page, club.clubId);
  await expect(page.getByText(/Inactive, no access until reactivated/)).toBeVisible();
  await roleTab(page, /Secretary/).click();
  await page.getByRole("textbox", { name: "Role Name" }).fill("Head Secretary");
  await saveBar(page).click();
  await expect(toast(page, "Exec roles saved.")).toBeVisible();
  const holders = await db.q<{ student_id: number; role_name: string }>(
    `select student_id, role_name from student_role_assignment join role_data using (role_id) where student_role_assignment.club_id = $1 order by role_name`,
    [club.clubId],
  );
  expect(holders).toEqual([
    { student_id: b.studentId, role_name: "Head Secretary" },
    { student_id: a.studentId, role_name: "Treasurer" },
  ]);
});
