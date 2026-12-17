import fs from "node:fs";
import * as XLSX from "xlsx";
import { unzipSync, strFromU8 } from "fflate";
import { test, expect, actAs, toast, fullName } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Page } from "@playwright/test";

// Admin Reports: every quick report exports, in Excel and CSV, and a test club's data comes out right.

type Row = Record<string, string | number>;

const reportRow = (page: Page, name: string) => page.locator(".reports-row").filter({ hasText: name });

async function openReports(page: Page) {
  await actAs(page, "admin");
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
}

/** Clicks a quick report's Export, waits for the file and the success toast, and returns the file's path and name. */
async function exportReport(page: Page, name: string, as: string) {
  const downloading = page.waitForEvent("download");
  await reportRow(page, name).getByRole("button", { name: "Export" }).click();
  const download = await downloading;
  await expect(toast(page, `${name} exported as ${as}.`)).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /Could not export/ })).toHaveCount(0);
  return { path: (await download.path())!, fileName: download.suggestedFilename() };
}

/** Rows of one sheet of an .xlsx, keyed by its header row. */
function sheetRows(path: string, sheet?: string): Row[] {
  const book = XLSX.read(fs.readFileSync(path));
  const ws = book.Sheets[sheet ?? book.SheetNames[0]];
  expect(ws, `sheet ${sheet}`).toBeTruthy();
  return XLSX.utils.sheet_to_json<Row>(ws, { defval: "" });
}

/** A club with 2 active members (one an exec), an inactive one, a group, a staff sponsor and a past event with marks. */
async function setup() {
  const club = await db.createClub("Reports");
  const [a, b, c] = await db.students(70, 3);
  await db.addMembers(club.clubId, [a.studentId, b.studentId]);
  await db.addMembers(club.clubId, [c.studentId], { active: false });
  const group = await db.createGroup(club.clubId, "Team", [a.studentId, b.studentId]);
  const { eventId } = await db.createEvent(club.clubId, { name: "Report Meeting", date: db.schoolDate(-1), groupIds: [group] });
  await db.markAttendance(eventId, a.studentId, "Present");
  await db.markAttendance(eventId, b.studentId, "Absent");
  await db.createRole(club.clubId, "President", ["take_attendance"], [a.studentId]);
  await db.assignStaff(club.clubId, "ibennett@hse.k12.in.us");
  return { ...club, eventId, a, b, c };
}

test("every quick report exports to Excel with the club's data", async ({ page }) => {
  const s = await setup();
  await openReports(page);
  const mine = (rows: Row[]) => rows.filter((r) => r.Club === s.clubName);

  // School Summary: one Measure/Value sheet
  const summary = sheetRows((await exportReport(page, "School Summary", "Excel")).path);
  for (const measure of ["Clubs", "Students In A Club", "Events", "Attendance Rate"]) {
    expect(summary.some((r) => r.Measure === measure), measure).toBe(true);
  }
  expect(Number(summary.find((r) => r.Measure === "Clubs")!.Value)).toBeGreaterThanOrEqual(1);

  const totals = mine(sheetRows((await exportReport(page, "Club Totals", "Excel")).path));
  expect(totals).toHaveLength(1);
  expect(totals[0]).toMatchObject({
    Members: 2,
    Execs: 1,
    Groups: 1,
    "HSE Staff": 1,
    "Outside Staff": 0,
    Events: 1,
    Present: 1,
    Absent: 1,
    "Total Marked": 2,
  });

  const byEvent = mine(sheetRows((await exportReport(page, "Attendance By Event", "Excel")).path));
  expect(byEvent).toHaveLength(1);
  expect(byEvent[0]).toMatchObject({ Event: "Report Meeting", Date: db.schoolDate(-1), "Expected Groups": "Team", Present: 1, Absent: 1 });

  const byStudent = sheetRows((await exportReport(page, "Attendance By Student", "Excel")).path);
  const aRow = byStudent.find((r) => Number(r["Student ID"]) === s.a.studentId);
  expect(aRow?.Clubs).toContain(s.clubName);
  expect(aRow?.["Last Name"]).toBe(s.a.lName);

  const log = mine(sheetRows((await exportReport(page, "Attendance Log", "Excel")).path));
  expect(log.map((r) => [Number(r["Student ID"]), r.Status]).sort()).toEqual(
    [
      [s.a.studentId, "Present"],
      [s.b.studentId, "Absent"],
    ].sort(),
  );

  const involvement = mine(sheetRows((await exportReport(page, "Student Involvement", "Excel")).path));
  expect(involvement).toHaveLength(3);
  expect(involvement.find((r) => Number(r["Student ID"]) === s.a.studentId)).toMatchObject({
    Membership: "Active",
    Exec: "Yes",
    "Exec Role": "President",
    Groups: "Team",
  });
  expect(involvement.find((r) => Number(r["Student ID"]) === s.c.studentId)).toMatchObject({ Membership: "Inactive", Exec: "No" });

  const roles = mine(sheetRows((await exportReport(page, "Student Exec Roles", "Excel")).path));
  expect(roles).toHaveLength(1);
  expect(roles[0]).toMatchObject({ Role: "President", "What The Role Allows": "Take Attendance", "First Name": s.a.fName });

  const staff = mine(sheetRows((await exportReport(page, "Staff Assignments", "Excel")).path));
  expect(staff).toHaveLength(1);
  expect(staff[0]).toMatchObject({ Name: "Iroh Bennett", Email: "ibennett@hse.k12.in.us", Type: "HSE", Status: "Assigned" });

  const groups = mine(sheetRows((await exportReport(page, "Member Groups", "Excel")).path));
  expect(groups.map((r) => [r.Group, r["Group Size"], Number(r["Student ID"])]).sort()).toEqual(
    [
      ["Team", 2, s.a.studentId],
      ["Team", 2, s.b.studentId],
    ].sort(),
  );

  // Export All Tables: one sheet per table, this club among club_data's rows
  const all = await exportReport(page, "Export All Tables", "Excel");
  expect(all.fileName).toMatch(/^Export All Tables .*\.xlsx$/);
  const clubs = sheetRows(all.path, "club_data");
  expect(clubs.some((r) => Object.values(r).includes(s.clubName))).toBe(true);
});

test("reports export as CSV, and multi-sheet exports as a ZIP of CSVs", async ({ page }) => {
  const s = await setup();
  await openReports(page);
  await page.getByRole("group", { name: "File Format" }).getByRole("button", { name: "CSV" }).click();

  const totals = await exportReport(page, "Club Totals", "CSV");
  expect(totals.fileName).toMatch(/\.csv$/);
  const csv = fs.readFileSync(totals.path, "utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff); // UTF-8 byte order mark for Excel
  expect(csv).toContain("Club,Members,Execs,Groups");
  expect(csv).toContain(`${s.clubName},2,1,1,1,0,1`);

  const all = await exportReport(page, "Export All Tables", "a ZIP of CSV files");
  expect(all.fileName).toMatch(/\.zip$/);
  const files = unzipSync(fs.readFileSync(all.path));
  expect(Object.keys(files)).toContain("club_data.csv");
  expect(strFromU8(files["club_data.csv"])).toContain(s.clubName);
});

test("Include Royals Outreach adds Outreach history or warns it couldn't", async ({ page }) => {
  await openReports(page);
  const outreach = page.getByRole("switch", { name: "Include Royals Outreach" });
  test.skip((await outreach.count()) === 0, "Royals Outreach isn't linked (no OUTREACH_DATABASE_URL)");
  await outreach.locator("xpath=ancestor::label[1]").click();
  await expect(outreach).toBeChecked();

  const downloading = page.waitForEvent("download");
  await reportRow(page, "Club Totals").getByRole("button", { name: "Export" }).click();
  const download = await downloading;
  // Either merged in, or a warning that Outreach couldn't be reached: never an error
  await expect(
    page.getByRole("status").filter({ hasText: /Club Totals exported (as Excel|without Royals Outreach)/ }).last(),
  ).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /Could not export/ })).toHaveCount(0);
  const merged = download.suggestedFilename().includes("With Outreach");
  if (merged) expect(sheetRows((await download.path())!).length).toBeGreaterThan(0);
});

test("a student's name shows the same in the reports as in the club", async ({ page }) => {
  // Attendance By Student is keyed by SSOT names, so check one against the student list
  const s = await setup();
  await openReports(page);
  const rows = sheetRows((await exportReport(page, "Attendance By Student", "Excel")).path);
  const b = rows.find((r) => Number(r["Student ID"]) === s.b.studentId)!;
  expect(`${b["First Name"]} ${b["Last Name"]}`).toBe(fullName(s.b));
  expect(Number(b.Absent)).toBeGreaterThanOrEqual(1); // totals span all their clubs (kept test data too)
});
