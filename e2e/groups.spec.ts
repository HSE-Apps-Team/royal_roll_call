import { test, expect, actAs, toast, dialog, fullName } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Page } from "@playwright/test";

// Member Groups: groups are edited locally, then saved together with Save Changes.

test.beforeEach(async ({ page }) => actAs(page, "admin"));

const groupTab = (page: Page, name: string | RegExp) => page.getByRole("tablist", { name: "Member groups" }).getByRole("tab", { name });
const save = (page: Page) => page.getByRole("button", { name: "Save Changes" });

const groupsInDb = async (clubId: number) => {
  const rows = await db.q<{ group_name: string; student_id: number | null }>(
    `select g.group_name, a.student_id from club_member_groups g
     left join student_club_group_assignment a on a.group_id = g.group_id
     where g.club_id = $1 order by g.group_name, a.student_id`,
    [clubId],
  );
  const out: Record<string, number[]> = {};
  for (const r of rows) (out[r.group_name] ??= []).push(...(r.student_id === null ? [] : [r.student_id]));
  return out;
};

test("creates groups, fills them by search and paste, and saves", async ({ page }) => {
  const { clubId } = await db.createClub("Groups Build");
  const [a, b, c, outsider] = await db.students(30, 4);
  await db.addMembers(clubId, [a.studentId, b.studentId, c.studentId]);
  await page.goto(`/club/${clubId}/groups`);

  await page.getByRole("button", { name: "Add Group" }).click();
  await page.getByLabel("Group Name").fill("Juniors");
  await expect(page.getByText("You have unsaved changes.")).toBeVisible();

  // Search adds one member
  await page.getByLabel("Search By Name, ID Or Email").fill(fullName(a));
  await page.locator(".club-groups-result").filter({ hasText: fullName(a) }).getByRole("button", { name: "Add" }).click();

  // Paste adds another; someone outside the club stays in the box
  await page.getByLabel("Or Paste A List Of IDs Or Emails").fill(`${b.email}, ${outsider.studentId}`);
  await page.getByRole("button", { name: "Add Pasted List" }).click();
  await expect(page.getByText(`Added 1 student. Not in this club: ${outsider.studentId}.`)).toBeVisible();
  await expect(page.getByLabel("Or Paste A List Of IDs Or Emails")).toHaveValue(String(outsider.studentId));
  await expect(groupTab(page, /Juniors 2 Students/)).toBeVisible();

  // A second group
  await page.getByRole("button", { name: "Add Group" }).click();
  await page.getByLabel("Group Name").fill("Seniors");
  await page.getByLabel("Search By Name, ID Or Email").fill(String(c.studentId));
  await page.locator(".club-groups-result").filter({ hasText: fullName(c) }).getByRole("button", { name: "Add" }).click();

  await save(page).click();
  await expect(toast(page, "Member groups saved.")).toBeVisible();
  await expect(page.getByText("All changes saved.")).toBeVisible();
  expect(await groupsInDb(clubId)).toEqual({
    Juniors: [a.studentId, b.studentId].sort((x, y) => x - y),
    Seniors: [c.studentId],
  });

  // Saved groups show on the members page and after a reload
  await page.reload();
  await expect(groupTab(page, /Juniors 2 Students/)).toBeVisible();
  await expect(groupTab(page, /Seniors 1 Student/)).toBeVisible();
});

test("moves a student between groups so they are only ever in one", async ({ page }) => {
  const { clubId } = await db.createClub("Groups Move");
  const [a, b] = await db.students(34, 2);
  await db.addMembers(clubId, [a.studentId, b.studentId]);
  await db.createGroup(clubId, "Red", [a.studentId, b.studentId]);
  await db.createGroup(clubId, "Blue");
  await page.goto(`/club/${clubId}/groups`);

  await groupTab(page, /Blue/).click();
  await page.getByLabel("Search By Name, ID Or Email").fill(fullName(a));
  const result = page.locator(".club-groups-result").filter({ hasText: fullName(a) });
  await expect(result).toContainText("In Red");
  await result.getByRole("button", { name: "Move To This Group" }).click();

  // Paste the other: it's in Red, so it asks first
  await page.getByLabel("Or Paste A List Of IDs Or Emails").fill(String(b.studentId));
  await page.getByRole("button", { name: "Add Pasted List" }).click();
  await expect(page.getByText("1 student is already in another group.")).toBeVisible();
  await page.getByRole("button", { name: "Move All To This Group" }).click();

  await save(page).click();
  await expect(toast(page, "Member groups saved.")).toBeVisible();
  expect(await groupsInDb(clubId)).toEqual({ Blue: [a.studentId, b.studentId].sort((x, y) => x - y), Red: [] });
});

test("renames, deletes and discards", async ({ page }) => {
  const { clubId } = await db.createClub("Groups Edit");
  const [a] = await db.students(36, 1);
  await db.addMembers(clubId, [a.studentId]);
  const keepId = await db.createGroup(clubId, "Keep", [a.studentId]);
  await db.createGroup(clubId, "Drop");
  // An event assigned to the deleted group keeps its other group
  const event = await db.createEvent(clubId, { name: "Mixed", date: db.schoolDate(3), groupIds: [keepId] });
  await page.goto(`/club/${clubId}/groups`);

  // Discard undoes local edits
  await page.getByLabel("Group Name").fill("Changed");
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByLabel("Group Name")).toHaveValue("Keep");
  await expect(save(page)).toBeDisabled();

  // Empty and duplicate names are refused
  await page.getByLabel("Group Name").fill("  ");
  await save(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Every group needs a name." })).toBeVisible();
  await page.getByLabel("Group Name").fill("drop");
  await save(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "There is more than one group named" })).toBeVisible();

  // Rename and delete
  await page.getByLabel("Group Name").fill("Kept");
  await groupTab(page, /Drop/).click();
  await page.getByRole("button", { name: "Delete Group" }).click();
  await dialog(page, "Delete Group").getByRole("button", { name: "Delete Group" }).click();
  await save(page).click();
  await expect(toast(page, "Member groups saved.")).toBeVisible();
  expect(await groupsInDb(clubId)).toEqual({ Kept: [a.studentId] });
  const [eventGroups] = await db.q<{ n: number }>(`select count(*)::int as n from club_event_groups where event_id = $1`, [event.eventId]);
  expect(eventGroups.n).toBe(1);
});

test("deleting a group used by an event keeps the event", async ({ page }) => {
  const { clubId } = await db.createClub("Groups Event");
  const [a] = await db.students(37, 1);
  await db.addMembers(clubId, [a.studentId]);
  const g1 = await db.createGroup(clubId, "Only", [a.studentId]);
  const event = await db.createEvent(clubId, { name: "Orphan", date: db.schoolDate(-1), groupIds: [g1] });
  await db.markAttendance(event.eventId, a.studentId, "Present", event.timeIds[0]);
  await page.goto(`/club/${clubId}/groups`);
  await page.getByRole("button", { name: "Delete Group" }).click();
  await dialog(page, "Delete Group").getByRole("button", { name: "Delete Group" }).click();
  await save(page).click();
  await expect(toast(page, "Member groups saved.")).toBeVisible();

  // The event and its attendance stay, and its page still opens
  expect(await db.q(`select 1 from club_event_attendance where event_id = $1`, [event.eventId])).toHaveLength(1);
  await page.goto(`/club/${clubId}/events/${event.eventId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Orphan" })).toBeVisible();
  await expect(page.getByText(fullName(a))).toBeVisible();
});

test("the assigned students list removes a student", async ({ page }) => {
  const { clubId } = await db.createClub("Groups Roster");
  const [a, b] = await db.students(38, 2);
  await db.addMembers(clubId, [a.studentId, b.studentId]);
  await db.createGroup(clubId, "Team", [a.studentId, b.studentId]);
  await page.goto(`/club/${clubId}/groups`);
  await page.getByRole("button", { name: "Search Assigned Students" }).click();
  const roster = dialog(page, /Assigned Students · Team/);
  await expect(roster.getByText(fullName(a))).toBeVisible();
  await roster.locator(".club-roster-list > *").filter({ hasText: fullName(b) }).getByRole("button", { name: "Remove" }).click();
  await expect(roster.getByText(fullName(b))).toHaveCount(0);
  await roster.getByRole("button", { name: "Close" }).first().click();
  await save(page).click();
  await expect(toast(page, "Member groups saved.")).toBeVisible();
  expect(await groupsInDb(clubId)).toEqual({ Team: [a.studentId] });
});
