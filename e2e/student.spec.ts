import { test, expect } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Page } from "@playwright/test";

// What a student sees: Student Home (their clubs, required events, Club Executive Panel) and My
// Events (statuses and attendance numbers). These act as the dev student, whose clubs and events
// other test files leave alone, so the My Events numbers are checked as changes from before.

test.describe.configure({ mode: "serial" });

// Student Home lists only the next 3 events, so take the dev student out of this file's clubs
// from earlier runs (kept with E2E_KEEP_DATA) before starting.
test.beforeAll(async () => {
  const me = await db.devStudent();
  const mine = `(select club_id from club_data where club_name like 'PW Student %' or club_name like 'PW My Events %')`;
  await db.q(
    `delete from club_event_attendance where student_id = $1 and event_id in (select event_id from club_events where club_id in ${mine})`,
    [me.studentId],
  );
  await db.q(
    `delete from student_club_group_assignment where student_id = $1 and group_id in (select group_id from club_member_groups where club_id in ${mine})`,
    [me.studentId],
  );
  await db.q(`delete from student_club_membership where student_id = $1 and club_id in ${mine}`, [me.studentId]);
});

const eventRow = (page: Page, name: string) => page.locator(".my-event-row").filter({ hasText: name });
const clubCard = (page: Page, name: string) => page.locator(".club-card").filter({ hasText: name });
const stat = (page: Page, label: string) =>
  page.locator(".stat-card").filter({ has: page.locator(".stat-card-label", { hasText: label }) }).locator(".stat-card-value");

async function openMyEvents(page: Page) {
  await page.goto("/student/events");
  await expect(page.getByRole("heading", { level: 1, name: "My Events" })).toBeVisible();
}

/** "3 of 5" -> [3, 5]; "2" -> [2, 0]. */
const numbers = async (page: Page, label: string) => {
  const [a, b] = ((await stat(page, label).textContent()) ?? "").split(" of ").map(Number);
  return [a, b ?? 0];
};
const tabCount = async (page: Page, label: string) =>
  Number(((await page.getByRole("group", { name: "Events" }).getByRole("button", { name: new RegExp(`^${label}`) }).textContent()) ?? "").replace(/\D/g, ""));

test("Student Home shows my clubs, my required events and the Club Executive Panel", async ({ page }) => {
  const me = await db.devStudent();
  const tag = Date.now().toString(36);

  // A club I'm in, in group Team, with an event today and one next week
  const club = await db.createClub("Student Club");
  await db.addMembers(club.clubId, [me.studentId]);
  const team = await db.createGroup(club.clubId, "Team", [me.studentId]);
  const other = await db.createGroup(club.clubId, "Other");
  await db.createEvent(club.clubId, { name: `Today Meeting ${tag}`, date: db.schoolDate(0), groupIds: [team] });
  // I'm in a second group too; an event for both of my groups shows once
  const crew = await db.createGroup(club.clubId, "Crew", [me.studentId]);
  await db.createEvent(club.clubId, { name: `Both Groups ${tag}`, date: db.schoolDate(0), groupIds: [team, crew] });
  await db.createEvent(club.clubId, { name: `Not My Group ${tag}`, date: db.schoolDate(0), groupIds: [other] });

  // A club where I'm an exec
  const exec = await db.createClub("Student Exec Club");
  await db.addMembers(exec.clubId, [me.studentId]);
  await db.createRole(exec.clubId, "President", ["manage_members"], [me.studentId]);

  // A club I was deactivated in: neither it nor its events show
  const gone = await db.createClub("Student Old Club");
  await db.addMembers(gone.clubId, [me.studentId], { active: false });
  const goneTeam = await db.createGroup(gone.clubId, "Team", [me.studentId]);
  await db.createEvent(gone.clubId, { name: `Old Club Meeting ${tag}`, date: db.schoolDate(0), groupIds: [goneTeam] });

  await page.goto("/student");
  await expect(page.getByRole("heading", { level: 1, name: `Welcome, ${me.fName} ${me.lName}!` })).toBeVisible();

  // My Clubs
  await expect(clubCard(page, club.clubName)).toContainText("Crew, Team");
  await expect(clubCard(page, exec.clubName).filter({ hasText: "Student Exec" }).first()).toBeVisible();
  await expect(clubCard(page, gone.clubName)).toHaveCount(0);

  // Required Club Events: only my group's, not the inactive club's
  const today = eventRow(page, `Today Meeting ${tag}`);
  await expect(today).toContainText("Today");
  await expect(today).toContainText(club.clubName);
  await expect(today).toContainText("Assigned to Team");
  await expect(eventRow(page, `Not My Group ${tag}`)).toHaveCount(0);
  await expect(eventRow(page, `Both Groups ${tag}`)).toHaveCount(1);
  await expect(eventRow(page, `Both Groups ${tag}`)).toContainText("Assigned to Crew, Team");
  await expect(eventRow(page, `Old Club Meeting ${tag}`)).toHaveCount(0);

  // Club Executive Panel opens the exec club's panel
  await clubCard(page, exec.clubName)
    .filter({ has: page.getByRole("button", { name: "Club Executive Panel" }) })
    .getByRole("button", { name: "Club Executive Panel" })
    .click();
  await expect(page).toHaveURL(new RegExp(`/club/${exec.clubId}$`));
  await expect(page.getByRole("heading", { level: 1, name: exec.clubName })).toBeVisible();

  // My Events button
  await page.goto("/student");
  await page.getByRole("button", { name: "My Events" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My Events" })).toBeVisible();
});

test("My Events shows my statuses and counts them", async ({ page }) => {
  const me = await db.devStudent();
  const tag = Date.now().toString(36);
  await page.goto("/student");
  await openMyEvents(page);
  const [attended0, counted0] = await numbers(page, "Attended");
  const [late0] = await numbers(page, "Late");
  const [excused0] = await numbers(page, "Excused");
  const [missed0] = await numbers(page, "Missed");
  const upcoming0 = await tabCount(page, "Upcoming");
  const past0 = await tabCount(page, "Past");

  const club = await db.createClub("My Events");
  await db.addMembers(club.clubId, [me.studentId]);
  const team = await db.createGroup(club.clubId, "Team", [me.studentId]);
  const make = (name: string, days: number) =>
    db.createEvent(club.clubId, { name: `${name} ${tag}`, date: db.schoolDate(days), groupIds: [team] });
  const present = await make("Was Present", -10);
  const late = await make("Was Late", -8);
  const excused = await make("Was Excused", -6);
  await make("Never Marked", -4); // counts as missed
  const today = await make("Marked Today", 0);
  await make("Coming Up", 7);
  await db.markAttendance(present.eventId, me.studentId, "Present", present.timeIds[0]);
  await db.markAttendance(late.eventId, me.studentId, "Late", late.timeIds[0]);
  await db.markAttendance(excused.eventId, me.studentId, "Excused", excused.timeIds[0]);
  await db.markAttendance(today.eventId, me.studentId, "Present", today.timeIds[0]);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "My Events" })).toBeVisible();
  // 4 past events plus today's marked one count; Present, Late and today's Present are attended
  await expect(stat(page, "Attended")).toHaveText(`${attended0 + 3} of ${counted0 + 5}`);
  await expect(stat(page, "Late")).toHaveText(String(late0 + 1));
  await expect(stat(page, "Excused")).toHaveText(String(excused0 + 1));
  await expect(stat(page, "Missed")).toHaveText(String(missed0 + 1));
  expect(await tabCount(page, "Upcoming")).toBe(upcoming0 + 2);
  expect(await tabCount(page, "Past")).toBe(past0 + 4);

  // Upcoming: today's shows its status once marked; the future one shows the group
  await expect(eventRow(page, `Marked Today ${tag}`)).toContainText("Present");
  await expect(eventRow(page, `Coming Up ${tag}`)).toContainText("Assigned to Team");
  await expect(eventRow(page, `Coming Up ${tag}`)).toContainText("3:00");

  // Past
  await page.getByRole("group", { name: "Events" }).getByRole("button", { name: /^Past/ }).click();
  await expect(eventRow(page, `Was Present ${tag}`)).toContainText("Present");
  await expect(eventRow(page, `Was Late ${tag}`)).toContainText("Late");
  await expect(eventRow(page, `Was Excused ${tag}`)).toContainText("Excused");
  await expect(eventRow(page, `Never Marked ${tag}`)).toContainText("Absent");
  await expect(eventRow(page, `Coming Up ${tag}`)).toHaveCount(0);
});

test("the student nav opens My Events", async ({ page }) => {
  await page.goto("/student");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: /My Events/ })).toBeVisible();
  await nav.getByRole("link", { name: /My Events/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My Events" })).toBeVisible();
});
