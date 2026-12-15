import { test, expect, actAs, toast, dialog } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Locator, Page } from "@playwright/test";

// Events: Create Event (one date or many from the calendar), editing, deleting, and the list.

test.beforeEach(async ({ page }) => actAs(page, "admin"));

const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

/** Clicks a date in Create Event's calendar, moving to its month first. */
async function pickDate(create: Locator, iso: string) {
  const today = db.schoolDate(0);
  const monthsAhead = (Number(iso.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(iso.slice(5, 7)) - Number(today.slice(5, 7));
  for (let i = 0; i < monthsAhead; i++) await create.getByRole("button", { name: "Next month" }).click();
  await create.getByRole("button", { name: dayLabel(iso), exact: true }).click();
  for (let i = 0; i < monthsAhead; i++) await create.getByRole("button", { name: "Previous month" }).click();
}

async function fillTime(create: Locator, n: number, t: { label?: string; location: string; start: string; end: string }) {
  const time = create.getByRole("group", { name: `Time ${n}` });
  if (t.label) await time.getByLabel("Label (Optional)").fill(t.label);
  await time.getByLabel("Location").fill(t.location);
  await time.getByLabel("Start").fill(t.start);
  await time.getByLabel("End").fill(t.end);
}

const eventsOf = (clubId: number) =>
  db.q<{ event_id: number; name: string; date: string; description: string | null }>(
    `select event_id, name, to_char(date, 'YYYY-MM-DD') as date, description from club_events where club_id = $1 order by date`,
    [clubId],
  );

async function clubWithGroups() {
  const club = await db.createClub("Events");
  const s = await db.students(50, 3);
  await db.addMembers(club.clubId, s.map((x) => x.studentId));
  const varsity = await db.createGroup(club.clubId, "Varsity", [s[0].studentId, s[1].studentId]);
  const jv = await db.createGroup(club.clubId, "JV", [s[2].studentId]);
  return { ...club, students: s, varsity, jv };
}

async function openCreate(page: Page, clubId: number) {
  await page.goto(`/club/${clubId}/events`);
  await page.getByRole("button", { name: "Create Event" }).click();
  return dialog(page, "Create Event");
}

test("creates one event with two times on several dates", async ({ page }) => {
  const club = await clubWithGroups();
  const create = await openCreate(page, club.clubId);
  const submit = create.getByRole("button", { name: /^Create/ });
  await expect(submit).toBeDisabled();

  await create.getByLabel("Event Name").fill("Weekly Practice");
  await create.getByLabel("Description (Optional)").fill("Bring water.");
  await fillTime(create, 1, { label: "Before School", location: "Gym", start: "07:00", end: "07:45" });
  await create.getByRole("button", { name: "Add Another Time" }).click();
  await expect(create.getByRole("group", { name: "Time 2" }).getByLabel("Location")).toHaveValue("Gym");
  await fillTime(create, 2, { label: "After School", location: "Gym", start: "15:00", end: "16:30" });

  const dates = [db.schoolDate(1), db.schoolDate(8), db.schoolDate(15)];
  for (const d of dates) await pickDate(create, d);
  await expect(create.getByText("3 dates picked")).toBeVisible();

  await create.getByRole("checkbox", { name: /Varsity/ }).locator("xpath=ancestor::label[1]").click();
  await expect(create.getByText("2 members will be required to come.")).toBeVisible();
  await create.getByRole("checkbox", { name: /JV/ }).locator("xpath=ancestor::label[1]").click();
  await expect(create.getByText("3 members will be required to come.")).toBeVisible();

  await expect(submit).toHaveText("Create 3 Events");
  await submit.click();
  await expect(dialog(page, "Create Event")).toHaveCount(0);

  const saved = await eventsOf(club.clubId);
  expect(saved.map((e) => e.date)).toEqual(dates);
  expect(saved.every((e) => e.name === "Weekly Practice" && e.description === "Bring water.")).toBe(true);
  const times = await db.q<{ n: number }>(
    `select count(*)::int as n from club_event_times where event_id = any($1)`,
    [saved.map((e) => e.event_id)],
  );
  expect(times[0].n).toBe(6);

  // The list shows them as upcoming, with both times and groups
  await expect(page.getByRole("button", { name: "Upcoming (3)" })).toBeVisible();
  const first = page.locator(".events-row").first();
  await expect(first).toContainText("Weekly Practice");
  await expect(first).toContainText("Before School:");
  await expect(first).toContainText("After School:");
  await expect(first).toContainText("Members go to one of these times.");
  await expect(first).toContainText("3 members required");
});

test("won't create an event that ends before it starts or has no group", async ({ page }) => {
  const club = await clubWithGroups();
  const create = await openCreate(page, club.clubId);
  const submit = create.getByRole("button", { name: /^Create/ });
  await create.getByLabel("Event Name").fill("Bad Times");
  await fillTime(create, 1, { location: "Room 1", start: "15:00", end: "14:00" });
  await pickDate(create, db.schoolDate(2));
  await create.getByRole("checkbox", { name: /Varsity/ }).locator("xpath=ancestor::label[1]").click();
  await expect(create.getByText("Ends before it starts.")).toBeVisible();
  await expect(submit).toBeDisabled();

  await fillTime(create, 1, { location: "Room 1", start: "15:00", end: "16:00" });
  await expect(submit).toBeEnabled();
  await create.getByRole("checkbox", { name: /Varsity/ }).locator("xpath=ancestor::label[1]").click();
  await expect(create.getByText("Pick at least one group.")).toBeVisible();
  await expect(submit).toBeDisabled();

  // Unpicking the only date disables it too
  await create.getByRole("checkbox", { name: /Varsity/ }).locator("xpath=ancestor::label[1]").click();
  await create.getByRole("button", { name: /^Remove / }).click();
  await expect(create.getByText("No dates picked yet.")).toBeVisible();
  await expect(submit).toBeDisabled();

  await create.getByRole("button", { name: "Cancel" }).click();
  expect(await eventsOf(club.clubId)).toHaveLength(0);
});

test("tells a club with no groups to make one first", async ({ page }) => {
  const { clubId } = await db.createClub("Events No Groups");
  const create = await openCreate(page, clubId);
  await expect(create.getByText("This club has no member groups yet.")).toBeVisible();
  await create.getByRole("link", { name: "Create a member group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Member Groups" })).toBeVisible();
});

test("edits an event's name, date, times and groups", async ({ page }) => {
  const club = await clubWithGroups();
  const ev = await db.createEvent(club.clubId, {
    name: "Old Name",
    date: db.schoolDate(5),
    groupIds: [club.varsity],
    times: [
      { label: "Early", start: "07:00", end: "08:00", location: "A" },
      { label: "Late", start: "15:00", end: "16:00", location: "B" },
    ],
  });
  // Someone came to the first time; editing must keep that link
  await db.markAttendance(ev.eventId, club.students[0].studentId, "Present", ev.timeIds[0]);

  await page.goto(`/club/${club.clubId}/events`);
  await page.getByRole("button", { name: "Edit Old Name" }).click();
  const edit = dialog(page, "Edit Event");
  await expect(edit.getByLabel("Event Name")).toHaveValue("Old Name");
  await edit.getByLabel("Event Name").fill("New Name");
  await edit.getByLabel("Date").fill(db.schoolDate(6));
  await edit.getByRole("group", { name: "Time 1" }).getByLabel("Location").fill("A2");
  await edit.getByRole("button", { name: "Remove Time 2" }).click();
  await edit.getByRole("checkbox", { name: /JV/ }).locator("xpath=ancestor::label[1]").click();
  await edit.getByRole("button", { name: "Save Event" }).click();
  await expect(dialog(page, "Edit Event")).toHaveCount(0);

  const [saved] = await eventsOf(club.clubId);
  expect(saved).toMatchObject({ name: "New Name", date: db.schoolDate(6) });
  const times = await db.q<{ time_id: number; location: string }>(`select time_id, location from club_event_times where event_id = $1`, [ev.eventId]);
  expect(times).toEqual([{ time_id: ev.timeIds[0], location: "A2" }]);
  const [mark] = await db.q<{ time_id: number }>(`select time_id from club_event_attendance where event_id = $1`, [ev.eventId]);
  expect(mark.time_id).toBe(ev.timeIds[0]);
  const groups = await db.q(`select 1 from club_event_groups where event_id = $1`, [ev.eventId]);
  expect(groups).toHaveLength(2);
  await expect(page.locator(".events-row").filter({ hasText: "New Name" })).toContainText("3 members required");
});

test("deletes an event and its attendance", async ({ page }) => {
  const club = await clubWithGroups();
  const ev = await db.createEvent(club.clubId, { name: "Doomed", date: db.schoolDate(-3), groupIds: [club.varsity] });
  await db.markAttendance(ev.eventId, club.students[0].studentId, "Late", ev.timeIds[0]);
  await page.goto(`/club/${club.clubId}/events`);
  await page.getByRole("button", { name: /Past \(1\)/ }).click();
  await page.getByRole("button", { name: "Edit Doomed" }).click();
  await dialog(page, "Edit Event").getByRole("button", { name: "Delete Event" }).click();
  await dialog(page, "Delete Event").getByRole("button", { name: "Delete Event" }).click();
  await expect(toast(page, "Event deleted.")).toBeVisible();
  expect(await eventsOf(club.clubId)).toHaveLength(0);
  expect(await db.q(`select 1 from club_event_attendance where event_id = $1`, [ev.eventId])).toHaveLength(0);
});

test("splits events into upcoming and past with attendance counts", async ({ page }) => {
  const club = await clubWithGroups();
  const past = await db.createEvent(club.clubId, { name: "Last Week", date: db.schoolDate(-7), groupIds: [club.varsity, club.jv] });
  await db.markAttendance(past.eventId, club.students[0].studentId, "Present", past.timeIds[0]);
  await db.markAttendance(past.eventId, club.students[1].studentId, "Late", past.timeIds[0]);
  await db.markAttendance(past.eventId, club.students[2].studentId, "Excused");
  await db.createEvent(club.clubId, { name: "Today Meeting", date: db.schoolDate(0), groupIds: [club.varsity] });
  await db.createEvent(club.clubId, { name: "Next Week", date: db.schoolDate(7), groupIds: [club.jv] });

  await page.goto(`/club/${club.clubId}/events`);
  await expect(page.getByRole("button", { name: "Upcoming (2)" })).toBeVisible();
  const today = page.locator(".events-row").filter({ hasText: "Today Meeting" });
  await expect(today).toContainText("Today");
  await expect(today).toContainText("0 of 2 attended");
  await expect(today.getByRole("button", { name: /Take Attendance/ })).toBeVisible();
  await expect(page.locator(".events-row").filter({ hasText: "Next Week" })).toContainText("Attendance opens on the day");

  await page.getByRole("button", { name: "Past (1)" }).click();
  const row = page.locator(".events-row").filter({ hasText: "Last Week" });
  await expect(row).toContainText("2 of 3 attended");
  await expect(row).toContainText("1 late · 1 excused · 0 absent or unmarked");
  await row.getByRole("button", { name: /View Attendance/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Last Week" })).toBeVisible();

  // The Overview and side nav agree
  await page.goto(`/club/${club.clubId}`);
  await expect(page.getByRole("heading", { level: 2, name: "Today Meeting" })).toBeVisible();
  // 2 upcoming (today and next week); 2 of the 3 expected came last week
  await expect(page.locator("main")).toContainText(/3\s*Members\s*2\s*Upcoming Events\s*67%\s*Attendance, Last 1 Event/);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: /Events 1/ })).toBeVisible();
});

test("Edit Event on the attendance page opens the editor", async ({ page }) => {
  const club = await clubWithGroups();
  const ev = await db.createEvent(club.clubId, { name: "Jump To Edit", date: db.schoolDate(2), groupIds: [club.varsity] });
  await page.goto(`/club/${club.clubId}/events/${ev.eventId}`);
  await page.getByRole("button", { name: "Edit Event" }).click();
  await expect(dialog(page, "Edit Event").getByLabel("Event Name")).toHaveValue("Jump To Edit");
  await dialog(page, "Edit Event").getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(new RegExp(`/club/${club.clubId}/events$`));
  await page.reload();
  await expect(dialog(page, "Edit Event")).toHaveCount(0);
});
