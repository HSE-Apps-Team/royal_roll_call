import { test, expect, actAs, fullName, expectNotFound } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Page } from "@playwright/test";

// Look Up Students: the school-wide page for staff and admins, and the club panel's page that
// only covers one club's members and events.

const search = (page: Page) => page.getByPlaceholder("Search Students");
const studentTab = (page: Page, name: string) => page.getByRole("group", { name: "Matching Students" }).getByRole("button", { name });
const listRow = (page: Page, text: string) => page.locator(".student-lookup-list > *").filter({ hasText: text });
/** A row in Club Affiliations (event rows mention the club too). */
const clubRow = (page: Page, clubName: string) =>
  page.locator("section").filter({ has: page.getByText("Club Affiliations", { exact: true }) }).locator(".list-row").filter({ hasText: clubName });
const stat = (page: Page, label: string) =>
  page
    .locator(".student-lookup-stats .stat-card")
    .filter({ has: page.locator(".stat-card-label", { hasText: label }) })
    .locator(".stat-card-value");
const fact = (page: Page, label: string) =>
  page.locator(".student-lookup-facts > div").filter({ has: page.locator(".student-lookup-fact-label", { hasText: label }) });

/** A club where a is an exec in Team and b is inactive, with two past events and one upcoming. */
async function setup(offset: number) {
  const tag = Date.now().toString(36);
  const club = await db.createClub("Lookup");
  const [a, b, outsider] = await db.students(offset, 3);
  await db.addMembers(club.clubId, [a.studentId]);
  await db.addMembers(club.clubId, [b.studentId], { active: false });
  const team = await db.createGroup(club.clubId, "Team", [a.studentId, b.studentId]);
  await db.createRole(club.clubId, "President", ["take_attendance"], [a.studentId]);
  const e1 = await db.createEvent(club.clubId, { name: `First Meeting ${tag}`, date: db.schoolDate(-7), groupIds: [team] });
  const e2 = await db.createEvent(club.clubId, { name: `Second Meeting ${tag}`, date: db.schoolDate(-3), groupIds: [team] });
  await db.createEvent(club.clubId, { name: `Next Meeting ${tag}`, date: db.schoolDate(5), groupIds: [team] });
  await db.markAttendance(e1.eventId, a.studentId, "Present", e1.timeIds[0]);
  await db.markAttendance(e2.eventId, a.studentId, "Late", e2.timeIds[0]);
  await db.markAttendance(e1.eventId, b.studentId, "Excused", e1.timeIds[0]);
  return { ...club, tag, a, b, outsider };
}

for (const role of ["admin", "staff"] as const) {
  test(`${role} looks up any student by ID, email or name and sees their clubs and attendance`, async ({ page }) => {
    const s = await setup(role === "admin" ? 80 : 84);
    await page.goto(`/${role}/lookup`);
    await expect(page.getByRole("heading", { level: 1, name: "Look Up Students" })).toBeVisible();

    // By student ID
    await search(page).fill(String(s.a.studentId));
    await expect(studentTab(page, fullName(s.a))).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { level: 1, name: fullName(s.a) })).toBeVisible();
    const row = clubRow(page, s.clubName);
    await expect(row).toContainText("Team");
    await expect(row).toContainText("2 of 2 events attended");
    await expect(row).toContainText("Student Exec");
    await expect(listRow(page, `First Meeting ${s.tag}`)).toContainText("Present");
    await expect(listRow(page, `Second Meeting ${s.tag}`)).toContainText("Late");
    await expect(listRow(page, `Next Meeting ${s.tag}`)).toContainText("Upcoming");

    // By email: an inactive membership is marked, and its history still shows
    await search(page).fill(s.b.email.toUpperCase());
    await expect(page.getByRole("heading", { level: 1, name: fullName(s.b) })).toBeVisible();
    await expect(clubRow(page, s.clubName)).toContainText("Inactive");
    await expect(listRow(page, `First Meeting ${s.tag}`)).toContainText("Excused");

    // By name; a student in no test club still opens
    await search(page).fill(fullName(s.outsider));
    await expect(page.getByRole("heading", { level: 1, name: fullName(s.outsider) })).toBeVisible();
    await expect(clubRow(page, s.clubName)).toHaveCount(0);

    await search(page).fill("zzzz no such student");
    await expect(page.getByText("No students match your search.")).toBeVisible();
  });
}

test("the club's Look Up Students only covers its members and its events", async ({ page }) => {
  await actAs(page, "admin");
  const s = await setup(88);
  // a's attendance in another club stays out of this club's numbers
  const other = await db.createClub("Lookup Other");
  await db.addMembers(other.clubId, [s.a.studentId]);
  const otherTeam = await db.createGroup(other.clubId, "Elsewhere", [s.a.studentId]);
  const ev = await db.createEvent(other.clubId, { name: `Other Club Meeting ${s.tag}`, date: db.schoolDate(-2), groupIds: [otherTeam] });
  await db.markAttendance(ev.eventId, s.a.studentId, "Absent", ev.timeIds[0]);

  await page.goto(`/club/${s.clubId}/lookup`);
  await expect(page.getByRole("heading", { level: 1, name: "Look Up Students" })).toBeVisible();

  await search(page).fill(fullName(s.a));
  await expect(page.getByRole("heading", { level: 1, name: fullName(s.a) })).toBeVisible();
  await expect(fact(page, "Member Group")).toContainText("Team");
  await expect(fact(page, "Student ID")).toContainText(String(s.a.studentId));
  await expect(stat(page, "Attended")).toHaveText("2 of 2");
  await expect(stat(page, "Late")).toHaveText("1");
  await expect(stat(page, "Missed")).toHaveText("0");
  await expect(listRow(page, `Other Club Meeting ${s.tag}`)).toHaveCount(0);
  await expect(page.getByText("Student Exec").first()).toBeVisible();

  await search(page).fill(String(s.b.studentId));
  await expect(page.getByRole("heading", { level: 1, name: fullName(s.b) })).toBeVisible();
  await expect(page.locator(".banner-header")).toContainText("Inactive Member");

  // Students outside the club aren't found here
  await search(page).fill(String(s.outsider.studentId));
  await expect(page.getByText("No students match your search.")).toBeVisible();
});

test("a club exec needs Look Up Students in their role to open the club's lookup", async ({ page }) => {
  const me = await db.devStudent();
  const s = await setup(92);
  await db.addMembers(s.clubId, [me.studentId]);
  const roleId = await db.createRole(s.clubId, "Helper", ["take_attendance"], [me.studentId]);

  await page.goto("/student");
  await expectNotFound(page, `/club/${s.clubId}/lookup`);

  await db.q(
    `insert into role_permissions (role_id, permission_id) select $1, permission_id from permissions_list where permission_key = 'view_students'`,
    [roleId],
  );
  await page.goto(`/club/${s.clubId}/lookup`);
  await expect(page.getByRole("heading", { level: 1, name: "Look Up Students" })).toBeVisible();
  await search(page).fill(fullName(s.a));
  await expect(stat(page, "Attended")).toHaveText("2 of 2");
});
