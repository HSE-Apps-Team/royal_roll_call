import { test, expect, actAs, fullName, statusButton } from "./helpers/fixtures";
import * as db from "./helpers/db";
import type { Page } from "@playwright/test";

// The phone layout (Pixel 7): the menu drawer, pages that fit the screen, and taking attendance
// on a phone the way an exec would at the door.

let club: { clubId: number; clubName: string };
let eventId: number;
let member: db.SsotStudent;

test.beforeAll(async () => {
  club = await db.createClub("Phone");
  const me = await db.devStudent();
  [member] = await db.students(70, 1);
  await db.addMembers(club.clubId, [me.studentId, member.studentId]);
  const group = await db.createGroup(club.clubId, "Team", [member.studentId]);
  ({ eventId } = await db.createEvent(club.clubId, { name: "Phone Practice", date: db.schoolDate(0), groupIds: [group] }));
  await db.createRole(club.clubId, "Door", ["take_attendance"], [me.studentId]);
});

/** The page doesn't scroll sideways (nothing sticks out past the screen). */
async function expectFitsScreen(page: Page, what: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${what} is wider than the screen`).toBeLessThanOrEqual(1);
}

test("the menu drawer opens, navigates and closes", async ({ page }) => {
  await actAs(page, "admin");
  await page.goto(`/club/${club.clubId}`);
  await expect(page.getByRole("heading", { level: 1, name: club.clubName })).toBeVisible();
  await page.getByRole("button", { name: "Open Menu" }).click();
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("button", { name: "Events" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Events" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Menu" })).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("button", { name: "Open Menu" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open Menu" })).toHaveAttribute("aria-expanded", "false");
});

test("pages fit a phone screen", async ({ page }) => {
  const pages: [string, "admin" | "staff" | "student", string | RegExp][] = [
    ["/admin", "admin", /Welcome/],
    [`/club/${club.clubId}`, "admin", club.clubName],
    [`/club/${club.clubId}/members`, "admin", "Manage Members"],
    [`/club/${club.clubId}/groups`, "admin", "Member Groups"],
    [`/club/${club.clubId}/events`, "admin", "Events"],
    [`/club/${club.clubId}/events/${eventId}`, "admin", "Phone Practice"],
    [`/club/${club.clubId}/lookup`, "admin", "Look Up Students"],
    [`/club/${club.clubId}/roles`, "admin", "Exec And Roles"],
    [`/club/${club.clubId}/config`, "admin", "Club Config"],
    ["/student", "student", /Welcome/],
  ];
  for (const [path, role, heading] of pages) {
    await actAs(page, role);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading }).first()).toBeVisible();
    await expectFitsScreen(page, path);
  }
});

test("an exec takes attendance on a phone", async ({ page }) => {
  await page.goto("/student");
  await page.goto(`/club/${club.clubId}/events/${eventId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Phone Practice" })).toBeVisible();
  const present = statusButton(page, fullName(member), "Present");
  await present.scrollIntoViewIfNeeded();
  await present.tap();
  await expect(present).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(async () => (await db.q<{ status: string }>(`select status from club_event_attendance where event_id = $1`, [eventId]))[0]?.status)
    .toBe("Present");
});
