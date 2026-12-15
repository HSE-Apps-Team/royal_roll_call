import { test, expect, actAs, dialog, fullName, setChecked, toast } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Page } from "@playwright/test";

// Changes to the school's student list (hse-ssot, a test copy): staff adding a student the
// roster missed, and reactivating a student who left school. hse-ssot can't delete, so students
// added here are retired (made inactive) at the end of each test.

// These tests pick unused IDs one after another, so they run one at a time
test.describe.configure({ mode: "serial" });

const created: number[] = [];
test.afterEach(async () => {
  for (const id of created.splice(0)) await db.retireStudent(id);
});

const membershipOf = async (clubId: number, studentId: number) =>
  (
    await db.q<{ membership_status: boolean | null }>(
      `select membership_status from student_club_membership where club_id = $1 and student_id = $2`,
      [clubId, studentId],
    )
  )[0];

async function pasteIds(page: Page, clubId: number, text: string) {
  await page.goto(`/club/${clubId}/members`);
  await page.getByRole("button", { name: "Add Students" }).first().click();
  const add = dialog(page, "Add Students");
  await add.getByRole("button", { name: "Paste A List" }).click();
  await add.getByLabel("Student IDs Or Emails").fill(text);
  await add.getByRole("button", { name: "Add Pasted List" }).click();
}

const tag = () => Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6);

test("staff add a student the roster missed, and they join the club", async ({ page }) => {
  await actAs(page, "staff");
  const { clubId } = await db.createClub("New Student");
  await db.assignStaff(clubId, "ibennett@hse.k12.in.us");
  const id = await db.unusedStudentId(db.ID_RANGES.added);
  created.push(id);
  const last = `newkid${tag()}`;
  const grad = new Date().getFullYear() + 2;

  await pasteIds(page, clubId, String(id));
  await dialog(page, "Check Students").getByRole("button", { name: "Yes, Add New Student" }).click();
  const form = dialog(page, "Add A New Student");
  await form.getByLabel("First Name").fill("  pw ");
  await form.getByLabel("Last Name").fill(last);
  await form.getByLabel("Email").fill(`PW.${id}@HSEstudents.org`);
  await form.getByLabel("Grad Class").fill(String(grad));
  await form.getByRole("button", { name: "Continue" }).click();

  // The check step shows the cleaned up details; Edit goes back with them kept
  const check = dialog(page, "Check New Student");
  const titled = `${last[0].toUpperCase()}${last.slice(1)}`;
  await expect(check.locator("dd")).toHaveText(["Pw", titled, String(id), String(grad), `pw.${id}@hsestudents.org`]);
  await check.getByRole("button", { name: "Edit" }).click();
  await expect(dialog(page, "Add A New Student").getByLabel("Last Name")).toHaveValue(last);
  await dialog(page, "Add A New Student").getByRole("button", { name: "Continue" }).click();
  await dialog(page, "Check New Student").getByRole("button", { name: "Add Student" }).click();

  await expect.poll(() => membershipOf(clubId, id)).toEqual({ membership_status: true });
  expect(await db.ssotStudent(id)).toMatchObject({
    f_name: "Pw",
    l_name: titled,
    email: `pw.${id}@hsestudents.org`,
    grad_year: grad,
    active: true,
    source: "manual",
    added_by: "ibennett@hse.k12.in.us",
  });
  expect(await db.ssotChanges(id)).toEqual([{ action: "manual_add", changed_by: "ibennett@hse.k12.in.us", app: "royal_roll_call" }]);

  // They show in the member list, and another club now adds them straight away
  await page.goto(`/club/${clubId}/members`);
  await expect(page.getByRole("row", { name: new RegExp(`Pw ${titled} ${id}`) })).toBeVisible();
  const other = await db.createClub("New Student 2");
  await db.assignStaff(other.clubId, "ibennett@hse.k12.in.us");
  await pasteIds(page, other.clubId, `pw.${id}@hsestudents.org`);
  await expect.poll(() => membershipOf(other.clubId, id)).toEqual({ membership_status: true });
  await expect(dialog(page, "Check Students")).toHaveCount(0);
});

test("adding a new student with a name already on the list offers that student instead", async ({ page }) => {
  await actAs(page, "admin");
  const { clubId } = await db.createClub("Same Name");
  const [existing] = await db.students(25, 1);
  const id = await db.unusedStudentId(db.ID_RANGES.added);

  await pasteIds(page, clubId, String(id));
  await dialog(page, "Check Students").getByRole("button", { name: "Yes, Add New Student" }).click();
  const form = dialog(page, "Add A New Student");
  await form.getByLabel("First Name").fill(existing.fName);
  await form.getByLabel("Last Name").fill(existing.lName);
  await form.getByLabel("Email").fill(`pw.same.${id}@hsestudents.org`);
  await form.getByLabel("Grad Class").fill(String(new Date().getFullYear() + 1));
  await form.getByRole("button", { name: "Continue" }).click();

  const check = dialog(page, "Check New Student");
  await expect(check.getByText("A student with this name is already on the student list. Is it them?")).toBeVisible();
  await check.getByRole("button", { name: "Add This Student Instead" }).click();
  await expect.poll(() => membershipOf(clubId, existing.studentId)).toEqual({ membership_status: true });
  // Nothing was added to the student list
  expect(await db.ssotStudent(id)).toBeNull();
});

test("a student who left school is reactivated and added from the paste list", async ({ page }) => {
  await actAs(page, "admin");
  const { clubId } = await db.createClub("Reactivate Paste");
  const s = await db.createLeftSchoolStudent();
  created.push(s.studentId);

  await pasteIds(page, clubId, String(s.studentId));
  const review = dialog(page, "Check Students");
  await expect(review).toContainText(fullName(s));
  await review.getByRole("button", { name: "Reactivate" }).click();
  const confirm = dialog(page, "Reactivate Student");
  await expect(confirm).toContainText(`Are you sure you want to reactivate ${fullName(s)} (${s.studentId})?`);
  // Back returns to the review without changing anything
  await confirm.getByRole("button", { name: "Back" }).click();
  expect((await db.ssotStudent(s.studentId))?.active).toBe(false);
  await dialog(page, "Check Students").getByRole("button", { name: "Reactivate" }).click();
  await dialog(page, "Reactivate Student").getByRole("button", { name: "Reactivate And Add" }).click();

  await expect.poll(() => membershipOf(clubId, s.studentId)).toEqual({ membership_status: true });
  expect((await db.ssotStudent(s.studentId))?.active).toBe(true);
  expect(await db.ssotChanges(s.studentId)).toEqual([{ action: "reactivate", changed_by: "tbeifong@hse.k12.in.us", app: "royal_roll_call" }]);
});

test("a member who left school is flagged, then reactivated from the search", async ({ page }) => {
  await actAs(page, "admin");
  const { clubId } = await db.createClub("Reactivate Search");
  const s = await db.createLeftSchoolStudent();
  created.push(s.studentId);
  await db.addMembers(clubId, [s.studentId], { active: false });
  const group = await db.createGroup(clubId, "Team");

  // Flagged in the member list; the membership can't be reactivated or grouped
  await page.goto(`/club/${clubId}/members`);
  const row = page.getByRole("row", { name: new RegExp(`${fullName(s)} ${s.studentId}`) });
  await expect(row).toContainText("Left School");
  await setChecked(row.getByRole("checkbox"), true);
  await page.getByRole("button", { name: "Reactivate" }).click();
  await expect(toast(page, `Student ${s.studentId} left school or isn't on the student list, so they can't be reactivated.`)).toBeVisible();
  expect((await membershipOf(clubId, s.studentId))?.membership_status).toBe(false);
  expect(await db.q(`select 1 from student_club_group_assignment where group_id = $1`, [group])).toHaveLength(0);

  // Reactivating them on the student list from the Add Students search brings the membership back
  await page.getByRole("button", { name: "Add Students" }).first().click();
  const add = dialog(page, "Add Students");
  await add.getByLabel("Search The Student List").fill(s.lName);
  const result = add.locator(".members-review-match").filter({ hasText: fullName(s) });
  await result.getByRole("button", { name: "Reactivate" }).click();
  await dialog(page, "Reactivate Student").getByRole("button", { name: "Reactivate And Add" }).click();
  await expect.poll(() => membershipOf(clubId, s.studentId)).toEqual({ membership_status: true });
  expect((await db.ssotStudent(s.studentId))?.active).toBe(true);
});

test("a club exec can't change the student list", async ({ page }) => {
  const me = await db.devStudent();
  const { clubId } = await db.createClub("Exec List");
  await db.addMembers(clubId, [me.studentId]);
  await db.createRole(clubId, "Recruiter", ["manage_members"], [me.studentId]);
  const s = await db.createLeftSchoolStudent();
  created.push(s.studentId);
  const missing = await db.unusedStudentId();

  await page.goto("/student");
  await pasteIds(page, clubId, `${missing}\n${s.studentId}`);
  const review = dialog(page, "Check Students");
  await expect(review.getByText("Ask a staff sponsor to add this student to the student list.")).toBeVisible();
  await expect(review.getByText("Ask a staff sponsor to reactivate this student.")).toBeVisible();
  await expect(review.getByRole("button", { name: "Yes, Add New Student" })).toHaveCount(0);
  await expect(review.getByRole("button", { name: "Reactivate" })).toHaveCount(0);
  expect(await db.ssotStudent(missing)).toBeNull();
  expect((await db.ssotStudent(s.studentId))?.active).toBe(false);
});
