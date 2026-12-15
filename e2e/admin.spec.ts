import { test, expect, actAs } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Page } from "@playwright/test";

// The admin home page: school-wide totals for this school year, today's events and the leader boards.
// Its totals cover every club, and other tests add clubs while this runs, so each total is checked
// against the database counted just before and just after the page loads.

const stat = (page: Page, label: string | RegExp) =>
  page.locator(".stat-card").filter({ has: page.locator(".stat-card-label", { hasText: label }) }).locator(".stat-card-value");

const num = async (page: Page, label: string | RegExp) => Number((await stat(page, label).innerText()).replace(/[^\d]/g, ""));

function yearStart() {
  const [year, month] = db.schoolDate(0).split("-").map(Number);
  return `${month >= 8 ? year : year - 1}-08-01`;
}

async function totals() {
  const [row] = await db.q<{ clubs: number; students: number; check_ins: number }>(
    `select
       (select count(*)::int from club_data where is_deleted = false) as clubs,
       (select count(distinct m.student_id)::int from student_club_membership m join club_data c using (club_id)
          where c.is_deleted = false and coalesce(m.membership_status, true)) as students,
       (select count(*)::int from club_event_attendance a join club_events e using (event_id) join club_data c on c.club_id = e.club_id
          where c.is_deleted = false and e.date >= $1 and a.status in ('Present', 'Late')) as check_ins`,
    [yearStart()],
  );
  return row;
}

const between = (value: number, a: number, b: number) => {
  expect(value).toBeGreaterThanOrEqual(Math.min(a, b));
  expect(value).toBeLessThanOrEqual(Math.max(a, b));
};

test("the admin home totals match the database", async ({ page }) => {
  await actAs(page, "admin");
  const before = await totals();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: /Welcome, Toph Beifong/ })).toBeVisible();
  const clubs = await num(page, /^Clubs$/);
  const students = await num(page, /^Students In Clubs$/);
  const checkIns = await num(page, /^Check Ins \d{4}-\d{2}$/);
  const after = await totals();

  between(clubs, before.clubs, after.clubs);
  between(students, before.students, after.students);
  between(checkIns, before.check_ins, after.check_ins);
  await expect(stat(page, "Attendance Rate")).toHaveText(/^(\d{1,3}%|None yet)$/);
  // The month chart runs August to this month
  await expect(page.getByRole("heading", { name: "Check Ins By Month" })).toBeVisible();
});

test("today's events list a club's event with its check ins and link to it", async ({ page }) => {
  await actAs(page, "admin");
  const club = await db.createClub("Admin Home");
  const [a, b, c] = await db.students(80, 3);
  await db.addMembers(club.clubId, [a.studentId, b.studentId, c.studentId]);
  const group = await db.createGroup(club.clubId, "Team", [a.studentId, b.studentId, c.studentId]);
  const { eventId } = await db.createEvent(club.clubId, {
    name: "Admin Home Practice",
    date: db.schoolDate(0),
    groupIds: [group],
    times: [{ start: "15:30", end: "17:00", location: "Gym" }],
  });
  await db.markAttendance(eventId, a.studentId, "Present");
  await db.markAttendance(eventId, b.studentId, "Late");
  await db.markAttendance(eventId, c.studentId, "Absent");
  // A deleted club's events don't count
  const gone = await db.createClub("Admin Home Deleted");
  await db.createEvent(gone.clubId, { name: "Deleted Club Practice", date: db.schoolDate(0), groupIds: [] });
  await db.q(`update club_data set is_deleted = true where club_id = $1`, [gone.clubId]);

  await page.goto("/admin");
  const today = page.locator("section").filter({ has: page.getByRole("heading", { name: "Today's Events" }) });
  const link = today.getByRole("link", { name: /Admin Home Practice/ }).filter({ hasText: club.clubName });
  await expect(link).toContainText(club.clubName);
  await expect(link).toContainText("3:30 PM");
  await expect(link).toContainText("2 check ins");
  await expect(today.getByText("Deleted Club Practice")).toHaveCount(0);

  await link.click();
  await expect(page).toHaveURL(new RegExp(`/club/${club.clubId}/events/${eventId}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Admin Home Practice" })).toBeVisible();
});
