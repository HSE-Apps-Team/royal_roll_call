import fs from "node:fs";
import * as XLSX from "xlsx";
import { chromium } from "@playwright/test";
import { test, expect, actAs, toast, fullName, statusButton, rosterRow } from "./helpers/fixtures";
import * as db from "./helpers/db";
import { writeBarcodeVideo } from "./helpers/barcode";
import type { Page } from "@playwright/test";

// Taking attendance on an event's page: the roster buttons, the search box, walk ins,
// Mark Rest Absent, more than one time, export, and the ID scanner (with a fake camera).

test.beforeEach(async ({ page }) => actAs(page, "admin"));

type Setup = Awaited<ReturnType<typeof setup>>;

/** A club with 3 members in the event's group, one member outside it, and one inactive member. */
async function setup(offset: number, opts: { date?: string; times?: db.TimeSpec[] } = {}) {
  const club = await db.createClub("Attendance");
  const [a, b, c, outside, inactive] = await db.students(offset, 5);
  await db.addMembers(club.clubId, [a, b, c, outside].map((s) => s.studentId));
  await db.addMembers(club.clubId, [inactive.studentId], { active: false });
  const group = await db.createGroup(club.clubId, "Team", [a.studentId, b.studentId, c.studentId, inactive.studentId]);
  await db.createGroup(club.clubId, "Other", [outside.studentId]);
  const event = await db.createEvent(club.clubId, {
    name: "Practice",
    date: opts.date ?? db.schoolDate(0),
    groupIds: [group],
    times: opts.times,
  });
  return { ...club, ...event, a, b, c, outside, inactive };
}

const marks = (eventId: number) =>
  db.q<{ student_id: number; status: string; method: string; is_walk_in: boolean; time_id: number | null }>(
    `select student_id, status, method, is_walk_in, time_id from club_event_attendance where event_id = $1 order by student_id`,
    [eventId],
  );

const markOf = async (eventId: number, studentId: number) => (await marks(eventId)).find((m) => m.student_id === studentId);

const stat = (page: Page, label: string) => page.locator(".attendance-stat").filter({ hasText: label });

async function open(page: Page, s: Setup) {
  await page.goto(`/club/${s.clubId}/events/${s.eventId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Practice" })).toBeVisible();
}

test("marks, changes and clears statuses from the roster", async ({ page }) => {
  const s = await setup(60);
  await open(page, s);

  // The roster is the active members of the event's groups
  await expect(page.getByRole("heading", { name: "Roster · 3 Students" })).toBeVisible();
  for (const x of [s.a, s.b, s.c]) await expect(rosterRow(page, fullName(x))).toBeVisible();
  await expect(rosterRow(page, fullName(s.inactive))).toHaveCount(0);
  await expect(rosterRow(page, fullName(s.outside))).toHaveCount(0);

  await statusButton(page, fullName(s.a), "Present").click();
  await statusButton(page, fullName(s.b), "Late").click();
  await statusButton(page, fullName(s.c), "Excused").click();
  await expect(statusButton(page, fullName(s.a), "Present")).toHaveAttribute("aria-pressed", "true");
  await expect(stat(page, "Present")).toContainText("1 / 3");
  await expect(stat(page, "Late")).toContainText("1 / 3");
  await expect(stat(page, "Excused")).toContainText("1");
  await expect(stat(page, "Not Marked")).toContainText("0");
  await expect.poll(async () => (await marks(s.eventId)).map((m) => [m.student_id, m.status, m.method])).toEqual(
    [
      [s.a.studentId, "Present", "Manual"],
      [s.b.studentId, "Late", "Manual"],
      [s.c.studentId, "Excused", "Manual"],
    ].sort((x, y) => (x[0] as number) - (y[0] as number)),
  );
  expect((await markOf(s.eventId, s.a.studentId))?.time_id).toBe(s.timeIds[0]);
  expect((await markOf(s.eventId, s.c.studentId))?.time_id).toBeNull();

  // Change one, clear one by clicking its status again
  await statusButton(page, fullName(s.c), "Absent").click();
  await statusButton(page, fullName(s.a), "Present").click();
  await expect(statusButton(page, fullName(s.a), "Present")).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => (await markOf(s.eventId, s.a.studentId))?.status ?? "none").toBe("none");
  await expect.poll(async () => (await markOf(s.eventId, s.c.studentId))?.status).toBe("Absent");

  // What was saved is what shows after a reload
  await page.reload();
  await expect(statusButton(page, fullName(s.b), "Late")).toHaveAttribute("aria-pressed", "true");
  await expect(statusButton(page, fullName(s.c), "Absent")).toHaveAttribute("aria-pressed", "true");
  await expect(statusButton(page, fullName(s.a), "Present")).toHaveAttribute("aria-pressed", "false");

  // The counters filter the roster
  await stat(page, "Late").click();
  await expect(page.getByRole("heading", { name: "Late · 1" })).toBeVisible();
  await expect(rosterRow(page, fullName(s.c))).toHaveCount(0);
  await page.getByRole("button", { name: "Show Everyone" }).click();
  await expect(rosterRow(page, fullName(s.c))).toBeVisible();
});

test("checks in by search, and in late mode marks late", async ({ page }) => {
  const s = await setup(65);
  await open(page, s);
  const search = page.getByPlaceholder("Search By Name, Student ID Or Email");

  await search.fill(s.a.email);
  const result = page.locator(".attendance-result").filter({ hasText: fullName(s.a) });
  await expect(result).toContainText("Assigned");
  await result.getByRole("button", { name: "Mark Present" }).click();
  await expect(toast(page, `${fullName(s.a)} marked present.`)).toBeVisible();
  await expect(search).toHaveValue("");

  await page.getByRole("switch", { name: "Mark New Check Ins As Late" }).locator("xpath=ancestor::label[1]").click();
  await search.fill(String(s.b.studentId));
  await page.locator(".attendance-result").filter({ hasText: fullName(s.b) }).getByRole("button", { name: "Mark Late" }).click();
  await expect(toast(page, `${fullName(s.b)} marked late.`)).toBeVisible();

  // Someone already checked in shows their status instead of a button
  await search.fill(s.a.email);
  await expect(page.locator(".attendance-result").filter({ hasText: fullName(s.a) }).getByText("Present")).toBeVisible();

  // Students not in the club, or inactive, aren't found
  await search.fill(s.inactive.email);
  await expect(page.getByText(`No club member matches "${s.inactive.email}".`)).toBeVisible();

  await expect.poll(async () => (await markOf(s.eventId, s.b.studentId))?.status).toBe("Late");
  expect((await markOf(s.eventId, s.a.studentId))?.method).toBe("Search");
  await expect(rosterRow(page, fullName(s.a))).toContainText("Searched");
});

test("asks before adding a member outside the event's groups as a walk in", async ({ page }) => {
  const s = await setup(70);
  await open(page, s);
  const search = page.getByPlaceholder("Search By Name, Student ID Or Email");
  await search.fill(s.outside.email);
  const result = page.locator(".attendance-result").filter({ hasText: fullName(s.outside) });
  await expect(result).toContainText("Not Assigned");

  // Don't Add leaves them off
  await result.getByRole("button", { name: "Mark Present" }).click();
  const prompt = page.getByRole("alertdialog", { name: "Not Assigned To This Event" });
  await prompt.getByRole("button", { name: "Don't Add" }).click();
  await expect(prompt).toHaveCount(0);
  expect(await markOf(s.eventId, s.outside.studentId)).toBeUndefined();

  // Add As Walk In puts them on the roster
  await result.getByRole("button", { name: "Mark Present" }).click();
  await page.getByRole("alertdialog", { name: "Not Assigned To This Event" }).getByRole("button", { name: "Add As Walk In" }).click();
  await expect(toast(page, `${fullName(s.outside)} added as a walk in.`)).toBeVisible();
  await expect(rosterRow(page, fullName(s.outside))).toContainText("Walk In");
  await expect(page.getByRole("heading", { name: "Roster · 4 Students" })).toBeVisible();
  await expect.poll(async () => (await markOf(s.eventId, s.outside.studentId))?.is_walk_in).toBe(true);

  // Walk ins stay on the roster after a reload, and count on the events list
  await page.reload();
  await expect(rosterRow(page, fullName(s.outside))).toContainText("Walk In");
  await page.goto(`/club/${s.clubId}/events`);
  await expect(page.locator(".events-row").filter({ hasText: "Practice" })).toContainText("1 of 4 attended");
});

test("Mark Rest Absent marks only the unmarked", async ({ page }) => {
  const s = await setup(75);
  await db.markAttendance(s.eventId, s.a.studentId, "Present", s.timeIds[0]);
  await open(page, s);
  await page.getByRole("button", { name: "Mark Rest Absent" }).click();
  await expect(toast(page, "Marked 2 students absent.")).toBeVisible();
  await expect(statusButton(page, fullName(s.a), "Present")).toHaveAttribute("aria-pressed", "true");
  await expect(statusButton(page, fullName(s.b), "Absent")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Mark Rest Absent" })).toBeDisabled();
  expect((await marks(s.eventId)).map((m) => m.status).sort()).toEqual(["Absent", "Absent", "Present"]);
});

test("records which time a student came to", async ({ page }) => {
  const s = await setup(80, {
    times: [
      { label: "Before School", start: "07:00", end: "07:45", location: "Gym" },
      { label: "After School", start: "15:00", end: "16:00", location: "Gym" },
    ],
  });
  await open(page, s);
  await page.getByLabel("Marking For").selectOption({ index: 1 });
  await statusButton(page, fullName(s.a), "Present").click();
  await expect(rosterRow(page, fullName(s.a))).toContainText("After School");
  await expect.poll(async () => (await markOf(s.eventId, s.a.studentId))?.time_id).toBe(s.timeIds[1]);
});

test("exports the attendance to Excel", async ({ page }) => {
  const s = await setup(85);
  await db.markAttendance(s.eventId, s.a.studentId, "Present", s.timeIds[0]);
  await db.markAttendance(s.eventId, s.b.studentId, "Excused");
  await open(page, s);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export Attendance" }).click()]);
  expect(download.suggestedFilename()).toBe(`Practice ${db.schoolDate(0)} Attendance.xlsx`);
  const path = test.info().outputPath("attendance.xlsx");
  await download.saveAs(path);
  const book = XLSX.read(fs.readFileSync(path));
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]]);
  const byId = new Map(rows.map((r) => [Number(r["Student ID"]), r]));
  expect(rows).toHaveLength(3);
  expect(byId.get(s.a.studentId)?.Status).toBe("Present");
  expect(byId.get(s.b.studentId)?.Status).toBe("Excused");
  expect(byId.get(s.c.studentId)?.Status).toBe("Not Marked");
  await expect(toast(page, "Attendance exported to Excel.")).toBeVisible();
});

test("a past event shows View Attendance and can still be corrected", async ({ page }) => {
  const s = await setup(90, { date: db.schoolDate(-10) });
  await open(page, s);
  await expect(page.getByText("Today", { exact: true })).toHaveCount(0);
  await statusButton(page, fullName(s.c), "Excused").click();
  await expect.poll(async () => (await markOf(s.eventId, s.c.studentId))?.status).toBe("Excused");
});

test("the ID scanner checks in a scanned student ID", async ({ pageErrors }, testInfo) => {
  const s = await setup(95);
  const video = writeBarcodeVideo(String(s.a.studentId).padStart(6, "0"), testInfo.outputPath("barcode.y4m"));
  // A browser of its own, whose camera plays the barcode video
  const browser = await chromium.launch({
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
  });
  try {
    const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, permissions: ["camera"] });
    await context.addCookies([{ name: "dev-role", value: "admin", url: testInfo.project.use.baseURL! }]);
    const page = await context.newPage();
    page.on("pageerror", (e) => pageErrors.push(`Uncaught: ${e.message}`));

    await page.goto(`/club/${s.clubId}/events/${s.eventId}`);
    await page.getByRole("button", { name: "Launch ID Scanner" }).click();
    await page.getByRole("button", { name: "Start Camera" }).click();
    await expect(page.locator(".attendance-scanner-side")).toContainText(fullName(s.a), { timeout: 30_000 });
    await expect.poll(async () => (await markOf(s.eventId, s.a.studentId))?.method, { timeout: 30_000 }).toBe("Scanned");
    expect((await markOf(s.eventId, s.a.studentId))?.status).toBe("Present");

    // The same card again doesn't check them in twice
    await page.waitForTimeout(3000);
    expect(await marks(s.eventId)).toHaveLength(1);

    await page.getByRole("button", { name: "Stop" }).click();
    await page.getByRole("button", { name: "Close Scanner" }).click();
    await expect(rosterRow(page, fullName(s.a))).toContainText("Scanned");
  } finally {
    await browser.close();
  }
});

test("the ID scanner says when a scanned ID isn't a club member", async ({ pageErrors }, testInfo) => {
  const s = await setup(100);
  const [stranger] = await db.students(106, 1);
  const video = writeBarcodeVideo(String(stranger.studentId).padStart(6, "0"), testInfo.outputPath("stranger.y4m"));
  const browser = await chromium.launch({
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
  });
  try {
    const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, permissions: ["camera"] });
    await context.addCookies([{ name: "dev-role", value: "admin", url: testInfo.project.use.baseURL! }]);
    const page = await context.newPage();
    page.on("pageerror", (e) => pageErrors.push(`Uncaught: ${e.message}`));
    await page.goto(`/club/${s.clubId}/events/${s.eventId}`);
    await page.getByRole("button", { name: "Launch ID Scanner" }).click();
    await page.getByRole("button", { name: "Start Camera" }).click();
    await expect(page.getByRole("alertdialog", { name: "No Club Member Found" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("alertdialog", { name: "No Club Member Found" }).getByRole("button", { name: "OK" }).click();
    expect(await marks(s.eventId)).toHaveLength(0);
  } finally {
    await browser.close();
  }
});
