import fs from "node:fs";
import * as XLSX from "xlsx";
import { test, expect, actAs, toast, dialog, fullName, setChecked } from "./helpers/fixtures";
import * as db from "./helpers/db";

// Manage Members: adding students every way the dialog offers, and changing members.

test.beforeEach(async ({ page }) => actAs(page, "admin"));

const memberRow = (page: import("@playwright/test").Page, s: db.SsotStudent) =>
  page.getByRole("row", { name: new RegExp(`^Select ${fullName(s)} ${s.studentId} `) });

/** Every member row (not the header's select-all row). */
const memberRows = (page: import("@playwright/test").Page) => page.getByRole("row", { name: /^Select (?!all shown)/ });

async function openAdd(page: import("@playwright/test").Page, clubId: number) {
  await page.goto(`/club/${clubId}/members`);
  await page.getByRole("button", { name: "Add Students" }).first().click();
  return dialog(page, "Add Students");
}

const membershipOf = async (clubId: number, studentId: number) =>
  (
    await db.q<{ membership_status: boolean | null; is_exec: boolean | null }>(
      `select membership_status, is_exec from student_club_membership where club_id = $1 and student_id = $2`,
      [clubId, studentId],
    )
  )[0];

test("adds a student from the search", async ({ page }) => {
  const { clubId } = await db.createClub("Members Search");
  const [s] = await db.students(10, 1);
  const add = await openAdd(page, clubId);
  await expect(page.getByText("No Members Yet")).toBeVisible();

  await add.getByLabel("Search The Student List").fill(s.lName.slice(0, 1));
  await expect(add.getByText(/Type at least 2/)).toBeVisible();
  await add.getByLabel("Search The Student List").fill(`${s.fName} ${s.lName}`);
  const result = add.locator(".members-review-match").filter({ hasText: String(s.studentId) });
  await result.getByRole("button", { name: "Add" }).click();
  await expect(toast(page, "Added 1 student.")).toBeVisible();
  await expect(memberRow(page, s)).toBeVisible();
  expect((await membershipOf(clubId, s.studentId))?.membership_status).toBe(true);

  // Searching again shows them as a member
  await page.getByRole("button", { name: "Add Students" }).first().click();
  await dialog(page, "Add Students").getByLabel("Search The Student List").fill(String(s.studentId));
  await expect(dialog(page, "Add Students").getByText("Already A Member")).toBeVisible();
});

test("adds a pasted list of IDs and emails, and explains what it couldn't add", async ({ page }) => {
  const { clubId } = await db.createClub("Members Paste");
  const [a, b, c, already] = await db.students(11, 4);
  await db.addMembers(clubId, [already.studentId]);
  const add = await openAdd(page, clubId);
  await add.getByRole("button", { name: "Paste A List" }).click();
  // ID with leading zeros, an email in capitals, duplicates, junk and a non-school email
  await add
    .getByLabel("Student IDs Or Emails")
    .fill(`${String(a.studentId).padStart(6, "0")}, ${b.email.toUpperCase()}\n${c.studentId};${c.studentId} ${already.studentId} 1234567 coach@gmail.com`);
  await add.getByRole("button", { name: "Add Pasted List" }).click();

  await expect(toast(page, "Added 3 students, 1 already in the club.")).toBeVisible();
  const errors = dialog(page).getByRole("alert");
  await expect(errors).toContainText("1234567: student IDs are up to 6 digits.");
  await expect(errors).toContainText("coach@gmail.com: enter a student ID or an email ending in @hsestudents.org.");
  for (const s of [a, b, c, already]) await expect(memberRow(page, s)).toBeVisible();
  await expect(page.getByText("4 Members")).toBeVisible();
});

test("an unknown student ID asks for a decision, and the new student form checks its fields", async ({ page }) => {
  const { clubId } = await db.createClub("Members Unknown");
  const unknown = await db.unusedStudentId();
  const add = await openAdd(page, clubId);
  await add.getByRole("button", { name: "Paste A List" }).click();
  await add.getByLabel("Student IDs Or Emails").fill(String(unknown));
  await add.getByRole("button", { name: "Add Pasted List" }).click();

  const check = dialog(page, "Check Students");
  await expect(check.getByText(new RegExp(`Student ID ${unknown} was not found`))).toBeVisible();
  await check.getByRole("button", { name: "Yes, Add New Student" }).click();

  const form = dialog(page, "Add A New Student");
  await expect(form.getByLabel("Student ID")).toHaveValue(String(unknown));
  await form.getByRole("button", { name: "Continue" }).click();
  const errors = form.getByRole("alert");
  await expect(errors).toContainText("First name is required.");
  await expect(errors).toContainText("Last name is required.");
  await expect(errors).toContainText("Email is required.");
  await expect(errors).toContainText("Grad class is required.");

  await form.getByLabel("First Name").fill("test");
  await form.getByLabel("Last Name").fill("person");
  await form.getByLabel("Email").fill("someone@gmail.com");
  await form.getByLabel("Grad Class").fill("1999");
  await form.getByRole("button", { name: "Continue" }).click();
  await expect(errors).toContainText("Email must end in @hsestudents.org.");
  await expect(errors).toContainText(/Grad class must be between/);

  // An email that belongs to someone else is caught before anything is saved
  const [taken] = await db.students(15, 1);
  await form.getByLabel("Email").fill(taken.email);
  await form.getByLabel("Grad Class").fill(String(new Date().getFullYear() + 2));
  await form.getByRole("button", { name: "Continue" }).click();
  await expect(errors).toContainText(`${taken.email} already belongs to ${fullName(taken)}`);

  // Back and Skip leave without adding anyone (nothing is written to the student list)
  await form.getByRole("button", { name: "Back" }).click();
  await dialog(page, "Check Students").getByRole("button", { name: "Skip" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await db.q(`select 1 from student_club_membership where club_id = $1`, [clubId])).toHaveLength(0);
});

test("a mistyped ID offers the near match", async ({ page }) => {
  const { clubId } = await db.createClub("Members Typo");
  const [s] = await db.students(16, 1);
  // Swap the last two digits, a common typo, unless that is another student
  const id = String(s.studentId).padStart(6, "0");
  const typo = id.slice(0, 4) + id[5] + id[4];
  test.skip(typo === id, "ID ends in a repeated digit");
  const all = await db.activeStudents();
  test.skip(all.some((x) => x.studentId === Number(typo)), "the typo is a real student");

  const add = await openAdd(page, clubId);
  await add.getByRole("button", { name: "Paste A List" }).click();
  await add.getByLabel("Student IDs Or Emails").fill(typo);
  await add.getByRole("button", { name: "Add Pasted List" }).click();
  const check = dialog(page, "Check Students");
  await expect(check.getByText("Did you mean one of these students?")).toBeVisible();
  await check.locator(".members-review-match").filter({ hasText: String(s.studentId) }).getByRole("button", { name: "Add This Student" }).click();
  await expect(toast(page, "Added 1 student.")).toBeVisible();
  await expect(memberRow(page, s)).toBeVisible();
});

test("matches pasted names", async ({ page }) => {
  const { clubId } = await db.createClub("Members Names");
  const [a, b] = await db.students(17, 2);
  const add = await openAdd(page, clubId);
  await add.getByRole("button", { name: "Match By Name" }).click();
  await add.getByLabel("Student Names").fill(`${a.fName} ${a.lName}\n${b.lName}, ${b.fName}\nOnlyonename`);
  await add.getByRole("button", { name: "Match Names" }).click();
  await expect(toast(page, "Added 2 students.")).toBeVisible();
  await expect(memberRow(page, a)).toBeVisible();
  await expect(memberRow(page, b)).toBeVisible();
});

test("adds students from an uploaded spreadsheet", async ({ page }) => {
  const { clubId } = await db.createClub("Members Upload");
  const [a, b] = await db.students(19, 2);
  const file = test.info().outputPath("members.csv");
  fs.writeFileSync(file, `Student ID,First Name,Last Name\n${a.studentId},${a.fName},${a.lName}\n,,\n${b.studentId},,\n`);

  const add = await openAdd(page, clubId);
  await add.getByRole("button", { name: "Upload Excel" }).click();
  await add.locator('input[type="file"]').setInputFiles(file);
  await expect(add.getByText("members.csv · 2 students found")).toBeVisible();
  await add.getByRole("button", { name: "Add 2 Students" }).click();
  await expect(toast(page, "Added 2 students.")).toBeVisible();
  await expect(memberRow(page, a)).toBeVisible();
  await expect(memberRow(page, b)).toBeVisible();
});

test("deactivates, reactivates, groups and removes members", async ({ page }) => {
  const { clubId } = await db.createClub("Members Bulk");
  const [a, b, c] = await db.students(21, 3);
  await db.addMembers(clubId, [a.studentId, b.studentId, c.studentId]);
  const groupId = await db.createGroup(clubId, "Varsity");
  await db.createGroup(clubId, "JV");
  const event = await db.createEvent(clubId, { name: "Practice", date: db.schoolDate(-2), groupIds: [groupId] });
  await db.markAttendance(event.eventId, c.studentId, "Present", event.timeIds[0]);
  await page.goto(`/club/${clubId}/members`);

  // Add two to a group
  await setChecked(memberRow(page, a).getByRole("checkbox"), true);
  await setChecked(memberRow(page, b).getByRole("checkbox"), true);
  await expect(page.getByText("2 Students Selected")).toBeVisible();
  await page.getByRole("button", { name: "Change Groups" }).click();
  await dialog(page, "Change Groups For 2 Students").getByLabel("Member Group").selectOption({ label: "Varsity" });
  await dialog(page).getByRole("button", { name: "Add To Group" }).click();
  await expect(toast(page, "Added 2 students to Varsity.")).toBeVisible();
  await expect(memberRow(page, a)).toContainText("Varsity");
  await expect(memberRow(page, b)).toContainText("Varsity");

  // Adding one to a second group keeps the first
  await setChecked(memberRow(page, b).getByRole("checkbox"), true);
  await page.getByRole("button", { name: "Change Groups" }).click();
  await dialog(page).getByLabel("Member Group").selectOption({ label: "JV" });
  await dialog(page).getByRole("button", { name: "Add To Group" }).click();
  await expect(toast(page, "Added 1 student to JV.")).toBeVisible();
  await expect(memberRow(page, b)).toContainText("JV, Varsity");

  // Deactivate one: they stay listed as Inactive, history kept
  await setChecked(memberRow(page, a).getByRole("checkbox"), true);
  await page.getByRole("button", { name: "Remove" }).click();
  await dialog(page, "Remove 1 Student").getByRole("button", { name: "Deactivate Membership" }).last().click();
  await expect(toast(page, "Deactivated 1 student.")).toBeVisible();
  await expect(memberRow(page, a)).toContainText("Inactive");
  expect((await membershipOf(clubId, a.studentId)).membership_status).toBe(false);

  // Filter by status
  await page.getByRole("combobox", { name: "Status" }).selectOption({ label: "Inactive" });
  await expect(memberRow(page, a)).toBeVisible();
  await expect(memberRow(page, b)).toHaveCount(0);
  await page.getByRole("button", { name: "Clear Filters" }).click();
  await expect(memberRow(page, b)).toBeVisible();

  // Reactivate
  await setChecked(memberRow(page, a).getByRole("checkbox"), true);
  await page.getByRole("button", { name: "Reactivate" }).click();
  await expect(toast(page, "Reactivated 1 student.")).toBeVisible();
  await expect(memberRow(page, a)).toContainText("Active");
  expect((await membershipOf(clubId, a.studentId)).membership_status).toBe(true);

  // Remove with history: membership and attendance go
  await setChecked(memberRow(page, c).getByRole("checkbox"), true);
  await page.getByRole("button", { name: "Remove" }).click();
  const remove = dialog(page, "Remove 1 Student");
  await remove.getByRole("radio", { name: /Remove Membership And History/ }).click();
  await remove.getByRole("button", { name: "Remove And Delete History" }).click();
  await expect(toast(page, "Removed 1 student and their club history.")).toBeVisible();
  await expect(memberRow(page, c)).toHaveCount(0);
  expect(await membershipOf(clubId, c.studentId)).toBeUndefined();
  expect(await db.q(`select 1 from club_event_attendance where event_id = $1`, [event.eventId])).toHaveLength(0);

  // Remove from one group, then from every group
  await setChecked(memberRow(page, b).getByRole("checkbox"), true);
  await page.getByRole("button", { name: "Change Groups" }).click();
  await dialog(page).getByRole("radio", { name: /Remove From A Group/ }).click();
  await dialog(page).getByLabel("Member Group").selectOption({ label: "JV" });
  await dialog(page).getByRole("button", { name: "Remove From Group" }).click();
  await expect(toast(page, "Removed 1 student from JV.")).toBeVisible();
  await expect(memberRow(page, b)).not.toContainText("JV");
  await expect(memberRow(page, b)).toContainText("Varsity");

  await setChecked(memberRow(page, b).getByRole("checkbox"), true);
  await page.getByRole("button", { name: "Change Groups" }).click();
  await dialog(page).getByRole("radio", { name: /Remove From A Group/ }).click();
  await dialog(page).getByLabel("Member Group").selectOption({ label: "Every Group" });
  await dialog(page).getByRole("button", { name: "Remove From Group" }).click();
  await expect(toast(page, "Removed 1 student from every group.")).toBeVisible();
  await expect(memberRow(page, b)).toContainText("No Group");
});

test("searches, filters and sorts the member list", async ({ page }) => {
  const { clubId } = await db.createClub("Members Filter");
  const list = await db.students(24, 4);
  await db.addMembers(clubId, list.map((s) => s.studentId));
  await db.createGroup(clubId, "Group A", [list[0].studentId]);
  await page.goto(`/club/${clubId}/members`);
  await expect(page.getByText("4 Members")).toBeVisible();

  await page.getByRole("textbox", { name: "Search" }).fill(list[1].email);
  await expect(memberRows(page)).toHaveCount(1);
  await expect(memberRow(page, list[1])).toBeVisible();
  await page.getByRole("textbox", { name: "Search" }).fill("");

  await page.getByRole("combobox", { name: "Member Group" }).selectOption({ label: "Group A" });
  await expect(memberRows(page)).toHaveCount(1);
  await page.getByRole("combobox", { name: "Member Group" }).selectOption({ label: "No Group" });
  await expect(memberRows(page)).toHaveCount(3);
  await page.getByRole("button", { name: "Clear Filters" }).click();

  await page.getByRole("combobox", { name: "Sort By" }).selectOption({ label: "First Name" });
  const firstNames = await memberRows(page).locator("td:nth-child(3)").allTextContents();
  expect(firstNames).toEqual([...firstNames].sort((x, y) => x.localeCompare(y, undefined, { sensitivity: "base" })));

  // Select all only selects what is shown
  await page.getByRole("textbox", { name: "Search" }).fill(list[2].lName);
  await setChecked(page.getByRole("checkbox", { name: "Select all shown students" }), true);
  await expect(page.getByText(/^\d+ Students? Selected$/)).toHaveText(
    `${await memberRows(page).count()} Student${(await memberRows(page).count()) === 1 ? "" : "s"} Selected`,
  );
});

test("exports members to Excel", async ({ page }) => {
  const { clubId } = await db.createClub("Members Export");
  const list = await db.students(28, 3);
  await db.addMembers(clubId, list.map((s) => s.studentId));
  await page.goto(`/club/${clubId}/members`);
  await page.getByRole("textbox", { name: "Search" }).fill(list[0].email);
  await page.getByRole("button", { name: "Export" }).click();

  const exp = dialog(page, "Export Members");
  await expect(exp.getByText("1 student with the current search")).toBeVisible();
  await exp.getByRole("radio", { name: /All Members/ }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), exp.getByRole("button", { name: "Export To Excel" }).click()]);
  const path = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(path);
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(XLSX.read(fs.readFileSync(path)).Sheets[XLSX.read(fs.readFileSync(path)).SheetNames[0]]);
  expect(rows).toHaveLength(3);
  expect(rows.map((r) => Number(r["Student ID"])).sort()).toEqual(list.map((s) => s.studentId).sort());
});

test("a member who left school is flagged and can't be reactivated", async ({ page }) => {
  // hse-ssot is shared, so this uses a club member who isn't on the student list at all
  const { clubId } = await db.createClub("Members Unknown Student");
  const missing = await db.unusedStudentId();
  await db.addMembers(clubId, [missing], { active: false });
  await page.goto(`/club/${clubId}/members`);
  const row = page.getByRole("row", { name: new RegExp(`${missing}`) });
  await expect(row).toContainText("Unknown Student");
  await setChecked(row.getByRole("checkbox"), true);
  await page.getByRole("button", { name: "Reactivate" }).click();
  await expect(toast(page, /isn't on the student list, so they can't be reactivated/)).toBeVisible();
});

test("the Add Students dialog emails added students unless told not to", async ({ page }) => {
  // The test server runs with EMAIL_SENDING=off, so the app says no one was emailed instead of sending
  const { clubId } = await db.createClub("Members Notify");
  const [a, b] = await db.students(30, 2);
  let add = await openAdd(page, clubId);
  const notify = add.getByRole("checkbox", { name: "Email students to let them know" });
  await expect(notify).toBeChecked();
  await add.getByRole("button", { name: "Paste A List" }).click();
  await add.getByLabel("Student IDs Or Emails").fill(String(a.studentId));
  await add.getByRole("button", { name: "Add Pasted List" }).click();
  await expect(toast(page, "Added 1 student.")).toBeVisible();
  await expect(toast(page, "Email sending is off, so no one was emailed.")).toBeVisible();

  // Turned off: added quietly, no email note
  await page.reload();
  add = await openAdd(page, clubId);
  await setChecked(add.getByRole("checkbox", { name: "Email students to let them know" }), false);
  await add.getByRole("button", { name: "Paste A List" }).click();
  await add.getByLabel("Student IDs Or Emails").fill(String(b.studentId));
  await add.getByRole("button", { name: "Add Pasted List" }).click();
  await expect(toast(page, "Added 1 student.")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Email sending is off" })).toHaveCount(0);
  expect(await membershipOf(clubId, b.studentId)).toMatchObject({ membership_status: true });
});
